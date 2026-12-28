// Assembly build, by hand (test list docs/assembly-tests.md): the rows nothing else clicks through.
// Every action is a real click, drag or key; window.__sv is only read. ONLY = section letters (e.g. "AGT").
import { open, snap, idle, clickAt, check, finish, screenOf, OUT } from "./lib.mjs";
import { plateAndPin, faceSpot, doc, CYL, TOP } from "./mates.mjs";

const ONLY = process.env.ONLY || "";
const on = s => !ONLY || ONLY.includes(s);
const { browser, pg } = await open("asmbuild");

/** Runs one test row; a throw is a failed check with the message, so one broken row does not end the run. */
async function row(id, fn) {
  try { await fn(); }
  catch (e) { check(id, false, "the step ran without an error", String(e?.message ?? e).slice(0, 300), await snap(pg, `${id}-error`).catch(() => "")); }
  for (let i = 0; i < 2; i++) { await pg.keyboard.press("Escape").catch(() => {}); await pg.waitForTimeout(80); }
  for (const d of await pg.$$("dialog[open]")) await d.evaluate(d => d.close()).catch(() => {});
}
const treeRow = name => pg.locator("#asm-tree .ft-row").filter({ hasText: name }).first();
/** Right-clicks the component row and picks the menu item whose text starts with `item`. */
async function menu(name, item) {
  await treeRow(name).click();
  await treeRow(name).click({ button: "right" });
  await pg.waitForTimeout(250);
  const b = pg.locator("#asm-menu button").filter({ hasText: new RegExp(`^${item}`) }).first();
  await b.click({ timeout: 3000 });
  await pg.waitForTimeout(600);
}
const undo = async () => { await pg.click('#asm-quick [data-ac="undo"]'); await pg.waitForTimeout(700); await idle(pg); };
const redo = async () => { await pg.click('#asm-quick [data-ac="redo"]'); await pg.waitForTimeout(700); await idle(pg); };
const full = () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__sv.asm.doc)));
const shown = () => pg.evaluate(() => window.__sv.viewer.parts.map(p => ({ name: p.name, vis: p.group.visible })));
const toastText = () => pg.evaluate(() => [...document.querySelectorAll(".toast, #toasts > *")].map(e => e.textContent.trim()).filter(Boolean).join(" | "));
const bomRows = async () => {
  await pg.click('#asm-tools [data-ac="bom"]');
  await pg.waitForTimeout(800);
  const r = await pg.$$eval("#asm-bom-body tbody tr", trs => trs.map(tr => [...tr.cells].map(c => c.textContent.trim())));
  return r;
};
const closeBom = async () => { await pg.click('#asm-bom [data-a="close"]').catch(() => {}); await pg.waitForTimeout(300); };

const vp = await plateAndPin(pg);
const img0 = await snap(pg, "setup");
const d0 = await doc(pg);
check("setup", d0.comps.length === 2, "Plate fixed, Pin floating", d0.comps.map(c => [c.name, c.fixed]), img0);
const pinName = d0.comps[1].name, plateName = d0.comps[0].name, pinPart = pinName.replace(/<\d+>$/, "");
const bomOf = (rows, part) => rows.find(r => r[1] === part);
const topRow = () => pg.locator('#asm-tree .ft-row[data-id="asm"]').first();

// ---------- G Properties and menus ----------
if (on("G")) {
  await row("G1", async () => {
    await menu(pinName, "Hide component");
    const a = await shown(), dd = await full();
    const img = await snap(pg, "G1-hidden");
    await menu(pinName, "Show component");
    const b = await shown();
    check("G1", dd.components[1].hidden === true && a.filter(p => p.vis).length === 1 && b.filter(p => p.vis).length === 2, "Hide component takes the pin out of the view, Show brings it back", { a, b }, img);
  });
  await row("G3", async () => {
    // The colour picker is the system's own window (as a file chooser is): stand in for the person picking red in it.
    await pg.evaluate(() => {
      const click = HTMLInputElement.prototype.click;
      HTMLInputElement.prototype.click = function () {
        if (this.type !== "color") return click.call(this);
        window.__mcPicker = true;
        setTimeout(() => { this.value = "#d03030"; this.dispatchEvent(new Event("input")); this.dispatchEvent(new Event("change")); }, 100);
      };
    });
    await menu(pinName, "Component colour");
    const inp = await pg.evaluate(() => !!window.__mcPicker);
    await pg.waitForTimeout(700);
    const c1 = (await full()).components[1].color;
    const img = await snap(pg, "G3-red");
    await menu(pinName, "Reset colour");
    const c2 = (await full()).components[1].color;
    check("G3", !!inp && Array.isArray(c1) && c1[0] > 0.7 && c2 === undefined, "Component colour… sets the pin red; Reset colour takes it off", { picker: !!inp, c1, c2 }, img);
  });
  await row("G4", async () => {
    await menu(pinName, "Change transparency");
    const o1 = (await full()).components[1].opacity;
    const img = await snap(pg, "G4-trans");
    await menu(pinName, "Make opaque");
    const o2 = (await full()).components[1].opacity;
    check("G4", o1 === 0.35 && (o2 === undefined || o2 === 1), "Change transparency gives 0.35, Make opaque 1", { o1, o2 }, img);
  });
  await row("G2", async () => {
    const before = await bomRows(); await closeBom();
    await menu(pinName, "Suppress");
    const a = await shown(), bom = await bomRows(); await closeBom();
    const img = await snap(pg, "G2-suppressed");
    await menu(pinName, "Unsuppress");
    const b = await shown();
    check("G2", a.filter(p => p.vis).length === 1 && bom.length === before.length - 1 && b.filter(p => p.vis).length === 2,
      "Suppress takes the pin out of the view and the BOM; Unsuppress brings it back", { before: before.length, after: bom.length, a, b }, img);
  });
  await row("G6", async () => {
    await menu(pinName, "Rename");
    const ed = await pg.$("#asm-tree input.ft-ren");
    if (ed) { await ed.fill("Shaft pin"); await ed.press("Enter"); }
    await pg.waitForTimeout(600);
    const n1 = (await full()).components[1].name;
    const bom = await bomRows(); await closeBom();
    const img = await snap(pg, "G6-renamed");
    await undo();
    const n2 = (await full()).components[1].name;
    // F2 on the selected row renames too.
    await treeRow(n2).click();
    await pg.keyboard.press("F2");
    await pg.waitForTimeout(300);
    const f2 = !!(await pg.$("#asm-tree input.ft-ren"));
    await pg.keyboard.press("Escape");
    const inTree = (await pg.textContent("#asm-tree")).includes("Shaft pin") === false;  // after the undo
    check("G6", !!ed && n1 === "Shaft pin" && n2 === pinName && f2 && inTree,
      "Rename from the menu shows the new name in the tree (the BOM lists parts by part name, as in other CAD apps); undo restores it; F2 starts a rename", { n1, n2, f2, bom }, img);
  });
  await row("G5", async () => {
    const m0 = (await bomRows()); await closeBom();
    await menu(pinName, "Material");
    await pg.waitForTimeout(500);
    const q = await pg.$("#mat-q");
    if (q) { await q.fill("AISI 1020"); await pg.waitForTimeout(400); await pg.locator(".mat-list li").first().click(); await pg.waitForTimeout(200); await pg.locator('#mat-dlg button:has-text("OK"), #mat-dlg [data-a="ok"]').first().click(); }
    await pg.waitForTimeout(900);
    const dd = await full(), key = dd.components[1].part, mat = dd.parts[key].doc.material?.name;
    const m1 = await bomRows(); await closeBom();
    const img = await snap(pg, "G5-material");
    await undo();
    const back = (await full()).parts[key].doc.material?.name;
    const pinRow = bomOf(m1, pinPart);
    check("G5", !!q && /C22|1020/.test(mat ?? "") && !!pinRow && pinRow.some(c => /^0\.1[45]\d*$/.test(c)) && back !== mat,
      "Material… on the pin: the part takes AISI 1020, the BOM shows its mass (≈ 0.148 kg); undo takes it back", { mat, back, pinRow, before: m0 }, img);
  });
  await row("G11", async () => {
    await treeRow(plateName).click();
    await treeRow(pinName).click({ modifiers: ["Control"] });
    await pg.waitForTimeout(300);
    const status = await pg.textContent("#asm-status");
    await treeRow(pinName).click({ button: "right" });
    await pg.waitForTimeout(300);
    const hide = pg.locator("#asm-menu button").filter({ hasText: /^Hide/ }).first();
    await hide.click({ timeout: 3000 });
    await pg.waitForTimeout(900);
    const a = await shown();
    const img = await snap(pg, "G11-both-hidden");
    await undo();
    const b = await shown();
    check("G11", /Selected: 2/.test(status ?? "") && a.every(p => !p.vis) && b.every(p => p.vis), "Ctrl+click two rows: status says Selected: 2; Hide hides both; one undo shows both", { status, a, b }, img);
  });
  await row("G7", async () => {
    // Give the pin a mate first: concentric with the hole.
    await pg.click('#asm-tools [data-ac="mate"]');
    await pg.waitForTimeout(400);
    await clickAt(pg, await faceSpot(pg, 1, CYL)); await pg.waitForTimeout(300);
    await clickAt(pg, await faceSpot(pg, 0, CYL)); await pg.waitForTimeout(800);
    await pg.click('#asm-matebar [data-mb="ok"]'); await pg.waitForTimeout(1000); await idle(pg);
    await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
    await pg.waitForTimeout(400);
    const m0 = (await full()).mates?.length ?? 0;
    await menu(pinName, "Delete");
    const ask = await pg.textContent("dialog[open]").catch(() => "");
    await pg.locator("dialog[open] button").filter({ hasText: /^(Delete|OK|Yes)$/ }).first().click().catch(() => {});
    await pg.waitForTimeout(900);
    const dd = await full();
    const img = await snap(pg, "G7-deleted");
    await undo();
    const back = await full();
    check("G7", m0 === 1 && dd.components.length === 1 && !(dd.mates?.length) && back.components.length === 2 && back.mates?.length === 1 && /mate/i.test(ask ?? ""),
      "Delete a component with a mate: asked first (the question says its mates go too), the mate goes with it, one undo brings both back", { ask, m0, after: dd.mates?.length ?? 0, back: back.mates?.length }, img);
  });
}

// ---------- H Mates ----------
if (on("H")) {
  await row("H2", async () => {
    // Coincident pin top / plate top, then the same two faces again (the hole wall is hidden by the pin now).
    const coinc = async () => {
      await pg.click('#asm-tools [data-ac="mate"]');
      await pg.waitForTimeout(400);
      await clickAt(pg, await faceSpot(pg, 1, TOP)); await pg.waitForTimeout(300);
      await clickAt(pg, await faceSpot(pg, 0, TOP)); await pg.waitForTimeout(800);
      await pg.click('#asm-matebar [data-mbt="coincident"]').catch(() => {}); await pg.waitForTimeout(300);
      await pg.click('#asm-matebar [data-mb="ok"]').catch(() => {}); await pg.waitForTimeout(1000); await idle(pg);
      await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
      await pg.waitForTimeout(500);
    };
    await coinc();
    const dd = await full();
    const tf0 = dd.components[1].tf, n0 = dd.mates?.length ?? 0;
    await coinc();
    const d2 = await full(), msg = `${await toastText()} ${await pg.textContent("#asm-pm [data-mstatus]").catch(() => "")}`;
    const marks = await pg.$$eval("#asm-tree .ft-row", rs => rs.map(r => r.textContent.trim()).filter(t => /\(\+\)|over/i.test(t)));
    const img = await snap(pg, "H2-repeat");
    const moved = d2.components[1].tf.some((v, i) => Math.abs(v - tf0[i]) > 1e-6);
    check("H2", n0 === 2 && ((d2.mates.length === n0 && /over|already/i.test(msg)) || (d2.mates.length === n0 + 1 && marks.length > 0 && !moved)),
      "a second coincident mate of the same two faces is refused or marked over-defined; nothing moves", { n0, mates: d2.mates.map(m => m.type), msg, marks, moved }, img);
    while (((await full()).mates?.length ?? 0) > 1) await undo();
  });
  await row("H7", async () => {
    // A distance mate between the pin top and the plate top, then its value edited from the view.
    await pg.click('#asm-tools [data-ac="mate"]');
    await pg.waitForTimeout(400);
    await clickAt(pg, await faceSpot(pg, 1, TOP)); await pg.waitForTimeout(300);
    await clickAt(pg, await faceSpot(pg, 0, TOP)); await pg.waitForTimeout(800);
    await pg.click('#asm-matebar [data-mbt="distance"]'); await pg.waitForTimeout(400);
    const v = pg.locator('#asm-matebar [data-mb="val"]');
    await v.click({ clickCount: 3 }); await pg.keyboard.type("10"); await pg.keyboard.press("Enter");
    await pg.waitForTimeout(1200); await idle(pg);
    await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
    await pg.waitForTimeout(500);
    const d1 = await full(), m = d1.mates.find(x => x.type === "distance");
    const z1 = d1.components[1].tf[11];
    // Click the mate's row: the value shows in the view; double-click it to edit.
    await treeRow("Distance").click().catch(() => {});
    await pg.waitForTimeout(700);
    const lab = await pg.$(".asm-mval");
    let edited = false;
    if (lab) {
      await lab.dblclick(); await pg.waitForTimeout(400);
      const box = await pg.$(".mod-in");
      if (box) { await box.fill("25"); await box.press("Enter"); edited = true; }
    }
    await pg.waitForTimeout(1200); await idle(pg);
    const d2 = await full(), z2 = d2.components[1].tf[11];
    const img = await snap(pg, "H7-distance");
    check("H7", !!m && edited && Math.abs((d2.mates.find(x => x.type === "distance")?.value ?? 0) - 25) < 1e-9 && Math.abs(Math.abs(z2 - z1) - 15) < 1e-3,
      "click the distance mate: its value shows on the model; a double-click on it opens the Modify box; 25 moves the pin 15 mm", { m: !!m, label: !!lab, edited, z1, z2 }, img);
  });
}

// ---------- I Patterns ----------
if (on("I")) {
  await row("I1", async () => {
    // Free the pin from its mates first: delete them from the Mates folder rows.
    const dd = await full();
    for (const m of dd.mates ?? []) {
      await treeRow(m.name).click({ button: "right" }); await pg.waitForTimeout(200);
      await pg.locator("#asm-menu button").filter({ hasText: /^Delete/ }).first().click(); await pg.waitForTimeout(600);
    }
    await pg.click('#asm-tools [data-ac="pattern"]');
    await pg.waitForTimeout(500);
    // Seeds: click the pin; direction: the plate's long side face (normal ±X).
    await clickAt(pg, await faceSpot(pg, 1, CYL)); await pg.waitForTimeout(400);
    await pg.click('#asm-pm [data-focus="dir"]'); await pg.waitForTimeout(300);
    const side = await faceSpot(pg, 0, "f => f.type === 'plane' && Math.abs(f.normal[0]) > 0.99");
    if (side) await clickAt(pg, side);
    await pg.waitForTimeout(400);
    const sp = pg.locator('#asm-pm [data-pn="spacing"]'); await sp.fill("20"); await sp.press("Tab");
    const ct = pg.locator('#asm-pm [data-pn="count"]'); await ct.fill("4"); await ct.press("Tab");
    await pg.waitForTimeout(500);
    const img0 = await snap(pg, "I1-preview");
    await pg.click('#asm-pm [data-a="ok"]');
    await pg.waitForTimeout(1500); await idle(pg);
    const d1 = await full();
    const inst = await pg.evaluate(() => window.__sv.viewer.parts.map(p => p.name));
    const bom = await bomRows(); await closeBom();
    const img = await snap(pg, "I1-pattern");
    const pinRow = bomOf(bom, pinPart);
    check("I1", !!side && d1.patterns?.length === 1 && d1.patterns[0].count === 4 && inst.length === 5 && pinRow?.includes("4"),
      "Linear pattern of the pin along the plate's long side, 20 mm, 4 instances: 3 copies made, BOM quantity 4", { side: !!side, pat: d1.patterns, inst, pinRow }, img);
    void img0;
  });
  await row("I4", async () => {
    const p = (await full()).patterns?.[0];
    if (!p) throw new Error("no pattern");
    await treeRow(p.name).click({ button: "right" }); await pg.waitForTimeout(200);
    await pg.locator("#asm-menu button").filter({ hasText: /^Edit pattern/ }).first().click(); await pg.waitForTimeout(500);
    const ct = pg.locator('#asm-pm [data-pn="count"]'); await ct.fill("5"); await ct.press("Tab");
    await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1500); await idle(pg);
    const n5 = (await shown()).length;
    await treeRow(p.name).click({ button: "right" }); await pg.waitForTimeout(200);
    await pg.locator("#asm-menu button").filter({ hasText: /^Delete/ }).first().click(); await pg.waitForTimeout(1200); await idle(pg);
    const n2 = (await shown()).length, d = await full();
    const img = await snap(pg, "I4-deleted");
    check("I4", n5 === 6 && n2 === 2 && d.components.length === 2, "edit the pattern to 5: four copies; delete it: the seed stays", { n5, n2 }, img);
  });
}

// ---------- K Configurations and display states ----------
if (on("K")) {
  await row("K4", async () => {
    await topRow().click({ button: "right" });
    await pg.waitForTimeout(300);
    await pg.locator("#asm-menu button").filter({ hasText: /^Add configuration/ }).first().click().catch(() => {});
    await pg.waitForTimeout(800);
    const d = await full();
    const cfgRows = await pg.$$eval("#asm-tree .ft-config", r => r.map(x => x.textContent.trim()));
    // Delete both: the second refusal is the check.
    for (let i = 0; i < 2; i++) {
      const r = pg.locator("#asm-tree .ft-config").last();
      await r.click({ button: "right" }); await pg.waitForTimeout(250);
      await pg.locator("#asm-menu button").filter({ hasText: /^Delete/ }).first().click(); await pg.waitForTimeout(700);
    }
    const msg = await toastText(), left = (await full()).configs?.length;
    const img = await snap(pg, "K4-last");
    check("K4", (d.configs?.length ?? 0) === 2 && left === 1 && /at least one configuration/.test(msg), "Configurations ▸ Add configuration, delete both: the last is refused with a message", { cfgRows, left, msg }, img);
  });
  await row("K5", async () => {
    await topRow().click({ button: "right" });
    await pg.waitForTimeout(300);
    await pg.locator("#asm-menu button").filter({ hasText: /^Add display state/ }).first().click();
    await pg.waitForTimeout(800);
    const d1 = await full();
    await menu(pinName, "Hide component");
    const bomA = await bomRows(); await closeBom();
    const def = pg.locator("#asm-tree .ft-state").first();
    await def.click({ button: "right" }); await pg.waitForTimeout(250);
    await pg.locator("#asm-menu button").filter({ hasText: /^Activate/ }).first().click(); await pg.waitForTimeout(900);
    const inDefault = await shown(), bomB = await bomRows(); await closeBom();
    const img = await snap(pg, "K5-default");
    const st2 = pg.locator("#asm-tree .ft-state").last();
    await st2.click({ button: "right" }); await pg.waitForTimeout(250);
    await pg.locator("#asm-menu button").filter({ hasText: /^Activate/ }).first().click(); await pg.waitForTimeout(900);
    const inState2 = await shown();
    check("K5", (d1.states?.length ?? 0) === 2 && inDefault.every(p => p.vis) && inState2.filter(p => p.vis).length === 1 && bomA.length === bomB.length,
      "a second display state with the pin hidden: Default shows it, the new state hides it, the BOM is the same in both", { states: d1.states?.length, inDefault, inState2, bomA: bomA.length, bomB: bomB.length }, img);
    await def.click({ button: "right" }); await pg.waitForTimeout(250);
    await pg.locator("#asm-menu button").filter({ hasText: /^Activate/ }).first().click(); await pg.waitForTimeout(700);
  });
}

// ---------- T Undo ----------
if (on("T")) {
  await row("T1", async () => {
    const start = JSON.stringify((await full()).components.map(c => [c.name, c.color, c.opacity, c.suppressed, c.fixed]));
    await menu(pinName, "Change transparency");
    await menu(pinName, "Suppress");
    await menu(pinName, "Unsuppress");
    await menu(pinName, "Fix");
    const tip = await pg.getAttribute('#asm-quick [data-ac="undo"]', "title");
    // Ctrl+Z with the focus on the page (not in a field), as a person presses it.
    await pg.mouse.click(vp[0] + 300, vp[1] + 200);
    for (let i = 0; i < 4; i++) { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(500); }
    await idle(pg);
    const after = JSON.stringify((await full()).components.map(c => [c.name, c.color, c.opacity, c.suppressed, c.fixed]));
    for (let i = 0; i < 4; i++) { await pg.keyboard.press("Control+y"); await pg.waitForTimeout(500); }
    await idle(pg);
    const redone = (await full()).components[1];
    const img = await snap(pg, "T1-T2");
    check("T1", after === start && /Fix|Float/i.test(tip ?? ""), "four changes, Ctrl+Z four times: back to the start; the Undo tip names the last step", { tip, start, after }, img);
    check("T2", redone.fixed === true && redone.opacity === 0.35 && !redone.suppressed, "Ctrl+Y four times: back to the end state", redone);
    await menu(pinName, "Float");
    await menu(pinName, "Make opaque");
  });
  await row("T5", async () => {
    // Undo per tab: the part tab Plate keeps its own history.
    const tabs = await pg.$$eval("#doc-tabs [data-dt]", t => t.map(x => x.textContent.trim()));
    const before = await full();
    await pg.click('#asm-quick [data-ac="undo"]'); await pg.waitForTimeout(600);
    const partTab = pg.locator("#doc-tabs [data-dt]").filter({ hasText: /Part/ }).first();
    let partFeat = null;
    if (await partTab.count()) {
      await partTab.click(); await pg.waitForTimeout(1500); await idle(pg);
      partFeat = await pg.evaluate(() => window.__sv.model?.doc?.features?.length ?? null);
      await pg.locator("#doc-tabs [data-dt]").filter({ hasText: /Assembly/ }).first().click(); await pg.waitForTimeout(1500); await idle(pg);
    }
    await redo();
    check("T5", tabs.length >= 2 && (partFeat === null || partFeat >= 2) && (await full()).components.length === before.components.length,
      "undo in the assembly leaves the part tabs' features alone", { tabs, partFeat });
  });
}

// ---------- B Insert ----------
if (on("B")) {
  await row("B10", async () => {
    const n0 = (await full()).components.length;
    const tip0 = await pg.getAttribute('#asm-quick [data-ac="undo"]', "title");
    await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300);
    const [fc] = await Promise.all([pg.waitForEvent("filechooser", { timeout: 5000 }), pg.getByText(/^Browse/).first().click()]);
    await fc.setFiles([]);
    await pg.waitForTimeout(800);
    const n1 = (await full()).components.length, tip1 = await pg.getAttribute('#asm-quick [data-ac="undo"]', "title"), msg = await toastText();
    check("B10", n1 === n0 && tip0 === tip1, "Insert ▸ Browse…, picker cancelled: nothing changes, no undo step", { n0, n1, tip0, tip1, msg });
  });
  await row("B11", async () => {
    const { writeFileSync, mkdirSync } = await import("node:fs");
    mkdirSync(`${OUT}/files`, { recursive: true });
    const bad = `${OUT}/files/Broken.mcadprt`;
    writeFileSync(bad, Buffer.from("PK\u0003\u0004 this zip ends here"));
    const n0 = (await full()).components.length;
    await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300);
    const [fc] = await Promise.all([pg.waitForEvent("filechooser", { timeout: 5000 }), pg.getByText(/^Browse/).first().click()]);
    await fc.setFiles([bad]);
    await pg.waitForTimeout(1500);
    const msg = await toastText(), n1 = (await full()).components.length;
    const img = await snap(pg, "B11-broken");
    check("B11", n1 === n0 && /Broken/.test(msg) && /read|open/i.test(msg) && !/Error:|undefined|TypeError/.test(msg), "a damaged .mcadprt: a message naming the file; nothing inserted", { msg, n0, n1 }, img);
  });
  await row("B12", async () => {
    await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300);
    const [fc] = await Promise.all([pg.waitForEvent("filechooser", { timeout: 5000 }), pg.getByText(/^Browse/).first().click()]);
    const accept = await fc.element().getAttribute("accept");
    await fc.setFiles([]);
    check("B12", !!accept && !/mcaddrw/.test(accept), "the Insert picker does not offer drawings", { accept });
  });
}

// ---------- A Start ----------
if (on("A")) {
  await row("A5", async () => {
    const add = async () => {
      await pg.click("#file-btn");
      await pg.click('#file-menu [data-f="new-asm"]').catch(async () => { await pg.keyboard.press("Escape"); await pg.click("#new-more"); await pg.click('#new-menu [data-n="asm"], #new-menu button:has-text("assembly")'); });
      await pg.waitForTimeout(1200);
    };
    await add(); const n1 = await pg.evaluate(() => window.__sv.asm.doc?.name);
    const empty = await pg.textContent("#asm-tree").catch(() => "");
    const img1 = await snap(pg, "A1-empty");
    await add(); const n2 = await pg.evaluate(() => window.__sv.asm.doc?.name);
    const tabs = await pg.$$eval("#doc-tabs [data-dt]", t => t.map(x => x.textContent.trim()));
    const dis = await pg.$$eval("#asm-tools [data-ac]", bs => bs.filter(b => b.disabled).map(b => [b.dataset.ac, b.title || b.getAttribute("aria-description") || ""]));
    const img = await snap(pg, "A5-two");
    check("A1", /Insert a part or a STEP model to start/.test(empty ?? "") && dis.length > 0 && dis.every(d => d[1]), "a new assembly: the empty-state line, and the commands that need components are off and say why", { dis }, img1);
    check("A5", n1 && n2 && n1 !== n2 && tabs.filter(t => /Assembly/.test(t)).length >= 3, "two new assemblies: different names, each its own tab", { n1, n2, tabs }, img);
  });
}

await finish(browser, pg);
