// Typing probe over the app's panels (FP rows): types into every text field of each screen one key at a time
// and checks focus, caret and scroll stay put (focuslib.mjs). Report focus-probe.md in HT_OUT.
// ONLY = comma list of sections (part, sketch, mass, settings, material, sim, thermal, flow, macros, drawing).
import { writeFileSync, mkdirSync } from "node:fs";
import { open, check, finish, makeBlock, idle, cmd, OUT, snap } from "./lib.mjs";
import { probeFields, probeTable } from "./focuslib.mjs";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = s => !ONLY || ONLY.includes(s);
const { browser, pg } = await open("focusprobe");
const all = [];
const run = async (name, fn) => {
  if (!want(name)) return;
  try { await fn(); } catch (e) { all.push({ scope: name, i: -1, tag: "", type: "", attrs: "", label: "(scenario)", ok: false, why: `scenario failed: ${String(e.message).split("\n")[0]}` }); console.log(`scenario ${name} failed`, e.message); await snap(pg, `${name}-failed`).catch(() => {}); }
};
const probe = async (scope, label, o) => { const rows = await probeFields(pg, scope, label, o); all.push(...rows); for (const r of rows) if (!r.ok) console.log(`  ${label}: ${r.label || r.attrs} → ${r.why}`); return rows; };
const esc = async (n = 2) => { for (let i = 0; i < n; i++) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); } };

await makeBlock(pg, 100, 60, 20);
await esc();

await run("part", async () => {
  for (const c of ["Fillet", "Chamfer", "Shell", "Hole", "Linear pattern", "Plane"]) {
    try { await cmd(pg, c); } catch { continue; }
    await pg.waitForTimeout(700);
    await probe("#mc-pm", `Part ▸ ${c} panel`);
    if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel"); else await esc();
    await idle(pg);
  }
  // Features tree name filter.
  await probe("#tab-features", "Part ▸ Features tab");
});

await run("sketch", async () => {
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Front (XZ)" }).last().click();
  await pg.waitForTimeout(1000);
  await probe("#mc-pm", "Sketch panel");
  await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
  await idle(pg);
});

await run("mass", async () => {
  await pg.click("#cm-t-evaluate").catch(() => {});
  await pg.click("#mp-btn").catch(() => {});
  await pg.waitForTimeout(600);
  await probe("#mp-panel", "Evaluate ▸ Mass properties");
  await esc();
});

await run("settings", async () => {
  await pg.keyboard.press("Control+,");
  await pg.waitForSelector("#prefs-dlg[open]");
  for (const tab of await pg.$$eval('#prefs-dlg [role=tab]', els => els.map(e => e.id))) {
    await pg.click(`#${tab}`);
    await pg.waitForTimeout(200);
    await probe("#prefs-dlg", `Settings ▸ ${tab.replace("pt-", "")}`, { skip: f => /set-q/.test(f.attrs) });
  }
  await probe("#prefs-dlg", "Settings ▸ search", { skip: f => f.label !== "" && !/Search/i.test(f.label) });
  await pg.click('#prefs-dlg [data-a="cancel"]').catch(() => esc(1));
});

await run("material", async () => {
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="mat"]');
  await pg.waitForSelector("#mat-dlg[open]");
  await probe("#mat-dlg", "Material picker");
  await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300);
  await pg.click("#mat-dlg .mat-list li");
  await pg.click('#mat-dlg [data-a="ok"]');
  await idle(pg);
});

await run("sim", async () => {
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="new"]').catch(() => {});
  await idle(pg);
  for (const s of ["force", "pressure", "fixed", "moment", "gravity"]) {
    await pg.click(`#sim-tools [data-s="${s}"]`).catch(() => {});
    await pg.waitForTimeout(400);
    await probe("#sim-pm", `Simulation ▸ ${s} panel`);
    await pg.click("#sim-pm .pm-cancel").catch(() => esc(1));
    await pg.waitForTimeout(200);
  }
  await probe("#sim-tree", "Simulation ▸ Study tab");
});

await run("thermal", async () => {
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="mode-thermal"]').catch(() => {});
  await pg.waitForTimeout(300);
  await pg.click('#sim-tools [data-s="newthermal"]').catch(() => {});
  await idle(pg);
  for (const s of ["heat", "conv", "temp"]) {
    await pg.click(`#sim-tools [data-s="${s}"]`).catch(() => {});
    await pg.waitForTimeout(400);
    await probe("#sim-pm", `Thermal ▸ ${s} panel`);
    await pg.click("#sim-pm .pm-cancel").catch(() => esc(1));
    await pg.waitForTimeout(200);
  }
  await probe("#sim-tree", "Thermal ▸ Study tab");
});

await run("flow", async () => {
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="mode-flow"]').catch(() => {});
  await pg.waitForTimeout(300);
  await pg.click('#sim-tools [data-s="newtunnel"]').catch(() => {});
  await idle(pg);
  await probe("#sim-tree", "Flow ▸ wind tunnel Study tab");
  await pg.click('#sim-tools [data-s="newflow"]').catch(() => {});
  await idle(pg);
  await probe("#sim-tree", "Flow ▸ internal Study tab");
  await pg.click('#sim-tools [data-s="mode-structural"]').catch(() => {});
});

await run("macros", async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
  await pg.click('#mac-dlg [data-a="new"]').catch(() => {});
  await probe("#mac-dlg", "Macros window");
  await esc(1);
});

await run("drawing", async () => {
  await pg.click("#new-more");
  await pg.click("#new-drawing");
  await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
  await pg.click('#drw [data-ctab="layout"]').catch(() => {});
  await pg.click('#drw .drw-cmds [data-a="std3"]');
  await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 120000 });
  await pg.waitForTimeout(600);
  await esc();
  // The panel is made short, so it scrolls (the reported case: fields low in a long panel).
  await pg.setViewportSize({ width: 1440, height: 700 });
  await pg.waitForTimeout(300);
  await probe("#drw .drw-props", "Drawing ▸ Sheet panel");
  const v0 = await pg.evaluate(() => { const v = window.__sv.drw.doc().sheets[0].views[0], p = window.__sv.drw.placement(v.id); return { id: v.id, x: p.x, y: p.y }; });
  const [sx, sy] = await pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [v0.x, v0.y]);
  await pg.mouse.click(sx, sy); await pg.waitForTimeout(400);
  await probe("#drw .drw-props", "Drawing ▸ View panel");
  // A note placed on an empty spot of the sheet, then its panel.
  await esc();
  const tool = await pg.evaluate(() => { const b = document.querySelector('#drw .drw-cmds [data-an="note"]'); return b ? b.closest("[data-cpane]").dataset.cpane : null; });
  if (tool) {
    await pg.click(`#drw [data-ctab="${tool}"]`);
    await pg.click('#drw .drw-cmds [data-an="note"]');
    const [nx, ny] = await pg.evaluate(() => window.__sv.drw.sheetPt(30, 30));
    await pg.mouse.click(nx, ny); await pg.waitForTimeout(500);
    await probe("#drw .drw-props", "Drawing ▸ Note panel");
    await esc();
  }
  // Title block editor dialog (Sheet panel ▸ New title block…).
  await pg.mouse.click(5, 5).catch(() => {});
  await esc();
  if (await pg.isVisible('#drw [data-a="tbedit"]')) {
    await pg.click('#drw [data-a="tbedit"]');
    await pg.waitForSelector("#drw-tb-dlg[open]");
    await probe("#drw-tb-dlg", "Drawing ▸ Title block editor");
    await pg.keyboard.press("Escape");
  }
  await pg.setViewportSize({ width: 1440, height: 900 });
});

mkdirSync(OUT, { recursive: true });
const bad = all.filter(r => !r.ok);
writeFileSync(`${OUT}/focus-probe.md`, `# Typing probe\n\n${all.length} fields typed into, ${bad.length} lost the person's place.\n\n${probeTable(all)}\n`);
check("FP-1", all.length > 30 && !bad.length, "every text field keeps focus, caret and scroll while typing", { fields: all.length, bad: bad.map(b => `${b.scope}: ${b.label || b.attrs} → ${b.why}`) });
await finish(browser, pg);
