// The faults found in the Hole command, looked for in every part command (Andrey 2026-12-25, "check all features"):
// each command is started with nothing, a face, an edge, a closed sketch and a sketch of points selected, ✓ is pressed at
// once, then ✕. The rules in bugrules.mjs (the bugs list) are checked on every run. ONLY = command ids; PART=0/3 … 2/3 run
// thirds side by side.
import { writeFileSync } from "node:fs";
import { RULES } from "./bugrules.mjs";
import { open, makeBlock, clickAt, screenOf, OUT } from "./lib.mjs";
const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean);
const { browser, pg } = await open("samefaults");
const idle = async pg => { await pg.waitForTimeout(110); await pg.waitForFunction(() => document.querySelector("#mc-busy")?.hidden !== false, null, { timeout: 60000 }); await pg.waitForTimeout(40); };
await makeBlock(pg); await idle(pg);
const P = (id, x, y) => ({ id, t: "point", x, y });
await pg.evaluate(([circ, pts]) => window.__sv.modeller.store.change("Setup", d => d.features.push(circ, pts)), [
  { id: "sc", type: "sketch", name: "Circle1", plane: { std: "XY" }, ents: [P("c", 10, 5), { id: "k", t: "circle", c: "c", r: 6 }], rels: [], dims: [] },
  { id: "sp", type: "sketch", name: "Points1", plane: { std: "XY" }, ents: [P("p1", -20, 5), P("p2", -30, -10)], rels: [], dims: [] }]);
await idle(pg);
const cmds = await pg.evaluate(() => window.__sv.modeller.commandList());
const seen = () => pg.evaluate(() => {
  const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest(".sr-only");
  const txt = q => [...document.querySelectorAll(q)].filter(vis).map(e => e.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
  const mc = window.__sv.modeller, m = mc.mode, pm = document.querySelector("#mc-pm");
  return { mode: m.kind + (m.draft ? `:${m.draft.type}` : ""), title: txt("#mc-pm h3")[0] ?? "", step: txt("#mc-pm .pm-step"), err: txt("#mc-pm .pm-err, #mc-pm .mc-err, #mc-pm [role=alert]"),
    paras: txt("#mc-pm p, #mc-pm .pm-help").filter(x => x.length > 25), boxes: [...document.querySelectorAll("#mc-pm .pm-box")].filter(vis).map(b => ({ t: b.textContent.trim(), f: b.classList.contains("focus") })),
    toasts: txt("#toasts .toast .msg"), dialog: txt("dialog[open]").map(x => x.slice(0, 120)), planes: mc.planeMeshes.filter(p => p.userData.ref?.std).length, zero: /[−-]0(\.0+)?(?![\d.])/.test([...(pm?.querySelectorAll("input") ?? [])].map(i => i.value).join("|") + "|" + (vis(pm) ? pm.innerText : "")),
    text: pm && vis(pm) ? pm.innerText.replace(/\s+/g, " ").slice(0, 900) : "", hint: txt("#st-hint")[0] ?? "", focusText: (() => { const b = document.querySelector("#mc-pm .pm-box.focus"), g = b?.closest(".pm-field, fieldset"); return b ? `${g?.textContent ?? ""} ${b.title}` : ""; })(),
    takesSketch: !!m.draft && ("sketch" in m.draft || "profile" in m.draft || "profiles" in m.draft || "psketch" in m.draft || ["rib", "split", "wrap", "sweep", "loft", "extrude", "revolve", "helix"].includes(m.draft.type)), uses: m.draft ? ["sc", "sp"].filter(i => JSON.stringify(m.draft).includes(`"${i}"`)) : [],
    loose: mc.store.doc.features.slice(4).flatMap(f => ["sc", "sp"].filter(i => JSON.stringify(f).includes(`"${i}"`))).filter(i => !document.querySelector(`#mc-tree .ft-row[data-id="${i}"]`)?.classList.contains("child")),
    plain: [...(pm?.querySelectorAll('input[type=text]') ?? [])].filter(i => vis(i) && /^[-+]?\d+([.,]\d+)?$/.test(i.value.trim()) && !/^(decimal|numeric)$/.test(i.inputMode) && i.dataset.spin === undefined && i.dataset.nostep === undefined).map(i => Object.entries(i.dataset).flat().join("=")),
    undo: mc.store.undoLabel, doc: JSON.stringify({ ...mc.store.doc, views: 0 }) };
});
const reset = async () => {
  for (let i = 0; i < 5; i++) {
    const k = await pg.evaluate(() => [window.__sv.modeller.mode.kind, !!document.querySelector("dialog[open]")]);
    if (k[1]) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(80); if (await pg.locator("#confirm[open] [data-a=ok]").count()) await pg.click("#confirm [data-a=ok]"); continue; }
    if (k[0] === "none") break;
    if (await pg.locator("#mc-cancel").isVisible()) await pg.click("#mc-cancel").catch(() => {}); else await pg.keyboard.press("Escape");
    await pg.waitForTimeout(120); if (await pg.locator("#confirm[open] [data-a=ok]").count()) await pg.click("#confirm [data-a=ok]");
  }
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  await pg.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove()));
  await idle(pg);
};
const doc0 = (await seen()).doc;
const back = async () => { for (let i = 0; i < 6 && (await seen()).doc !== doc0; i++) { await pg.evaluate(() => window.__sv.modeller.undo()); await idle(pg); } };
const SEL = {
  none: async () => {}, face: async () => clickAt(pg, await screenOf(pg, [-35, 20, 20])), edge: async () => clickAt(pg, await screenOf(pg, [50, 30, 10])),
  circle: async () => pg.click('#mc-tree .ft-row[data-id="sc"]'), points: async () => pg.click('#mc-tree .ft-row[data-id="sp"]'),
};
// BR-15: every command of the bar can be found by its name (Ctrl+K, shortcuts).
const bar = await pg.evaluate(async () => { const got = new Set(); for (const t of ["features", "surfaces", "sheetmetal", "weldments"]) { document.querySelector(`#cm-t-${t}`)?.click(); await new Promise(r => setTimeout(r, 80)); document.querySelectorAll("#mc-tools [data-c]").forEach(b => got.add(b.dataset.c)); for (const f of document.querySelectorAll("#mc-tools [data-fly]")) { f.click(); await new Promise(r => setTimeout(r, 40)); document.querySelectorAll("#mc-menu [data-c]").forEach(b => got.add(b.dataset.c)); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); } } return [...got]; });
await pg.keyboard.press("Escape"); await pg.click("#cm-t-features");
const lost = bar.filter(id => !cmds.some(c => c[0] === id));
const [part, of] = (process.env.PART ?? "0/1").split("/").map(Number);
const out = [], skip = /^(undo|redo|save|step|exit|export|props|vault|sk|smdxf|smdwg|filter|measure|section|normal|savebodies|import|dxf)/;
let nth = 0;
for (const [id, label] of cmds) {
  if (ONLY.length ? !ONLY.includes(id) : skip.test(id)) continue;
  if (nth++ % of !== part) continue;
  for (const [s, pick] of Object.entries(SEL)) {
    try {
      await reset(); await back(); await pick(); await pg.waitForTimeout(150);
      await pg.evaluate(id => window.__sv.modeller.command(id), id); await pg.waitForTimeout(120); await idle(pg);
      const a = await seen(); let b = null, c;
      if (a.mode !== "none" && a.mode !== "sketch") { await pg.click("#mc-pm .pm-ok, #mc-ok", { timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(100); await idle(pg); b = await seen(); }
      const made = !!b && b.doc !== a.doc && b.mode === "none", loose = made ? b.loose : [];
      let undone; if (made) { await pg.evaluate(() => window.__sv.modeller.undo()); await idle(pg); undone = (await seen()).doc === doc0; }
      await reset(); c = await seen();
      const strip = x => x && { ...x, doc: undefined };
      out.push({ id, label, s, a: strip(a), b: strip(b), made, loose, undone, sel: s === "circle" ? "sc" : "sp", dirty: !made && c.doc !== doc0, left: c.undo });
    } catch (e) { out.push({ id, label, s, error: String(e).slice(0, 200) }); }
  }
  writeFileSync(`${OUT}/samefaults${of > 1 ? part : ""}.json`, JSON.stringify(out, null, 1));
  process.stdout.write(`${id} `);
}
writeFileSync(`${OUT}/samefaults${of > 1 ? part : ""}.json`, JSON.stringify(out, null, 1));
const bad = new Map();
if (lost.length && part === 0) console.log(`FAIL BR-15 Command search: not found by name: ${lost.join(", ")}`);
for (const r of out) { if (r.error) { console.log(`ERROR ${r.id} [${r.s}] ${r.error}`); continue; } r.none = out.find(x => x.id === r.id && x.s === "none" && !x.error); for (const [n, what, , test] of RULES) { const why = test(r); if (why) { const k = `${n} ${r.label}: ${why}`; bad.set(k, [...(bad.get(k) ?? []), r.s]); } } }
console.log("");
for (const [k, s] of [...bad].sort()) console.log(`FAIL ${k} [${s.join(",")}]`);
console.log(`\n${out.length} runs, page errors: ${pg.errors.length}`, pg.errors.slice(0, 5));
await browser.close();
