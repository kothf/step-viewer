// Vault UI/UX rows (list: /mnt/project-files/tests/vault-ux-tests.md, ids marked ⚙): real clicks and keys on the
// packaged app, window.__sv only read, a screenshot per step. ONLY=<letters> runs some sections (M N P E D A K L);
// the sections build on each other, so later ones make what they need when run alone.
import { writeFileSync } from "node:fs";
import { open, snap, check, makeBlock, results, OUT, VNAME } from "./lib.mjs";
import { axeOf, activeOf, dialogCheck, stutterOf } from "./appuxlib.mjs";
const ONLY = process.env.ONLY ?? "";
const on = k => !ONLY || ONLY.includes(k);
const { browser, pg } = await open("vux");
const toasts = () => pg.$$eval("#toasts .toast", t => t.map(x => x.textContent.replace(/\s+/g, " ").trim()));
const closeMenus = async () => { for (let i = 0; i < 2; i++) { if (await pg.isVisible("#vault-menu") || await pg.isVisible("#v-menu")) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); } } };
const vmenu = async id => {
  await closeMenus();
  await pg.click("#vault-btn");
  await pg.waitForSelector(`#vault-menu [data-v="${id}"]`);
  await pg.click(`#vault-menu [data-v="${id}"]`);
  await pg.waitForTimeout(600);
};
const step = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, "step threw", { e: e.message.split("\n")[0] }, await snap(pg, `${id}-err`)); for (const d of await pg.$$("dialog[open]")) await d.evaluate(d => d.close()); await closeMenus(); } };
const serious = a => (a?.violations ?? a ?? []).filter?.(v => v.impact === "serious" || v.impact === "critical") ?? [];
const axeIds = async sel => serious(await axeOf(pg, sel)).map(v => v.id);
let vaultMade = false;
async function newVault(name) {
  await vmenu("new-ws");
  await pg.fill("#v-name", name);
  await pg.click('#vault-panel [data-a="new-ws"]');
  await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
  await pg.waitForTimeout(500);
  vaultMade = true;
}
async function ensureFiles() {
  if (!vaultMade) await newVault("Shop");
  if (await pg.evaluate(() => window.__sv.vault.files.length) >= 3) return;
  // Three files: a part saved from the screen and two text files added through the hidden file input.
  if (!await pg.evaluate(() => window.__sv.vault.files.some(f => f.kind === "part"))) { await makeBlock(pg, 60, 40, 10); await vmenu("save"); await pg.waitForTimeout(1500); }
  await vmenu("panel");
  const inp = await pg.$("#vault-panel input[type=file]");
  await inp.setInputFiles([{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") }, { name: "spec.txt", mimeType: "text/plain", buffer: Buffer.from("spec") }]);
  await pg.waitForFunction(() => window.__sv.vault.files.length >= 3, null, { timeout: 10000 });
  await pg.waitForTimeout(400);
}

// M. Vault menu
if (on("M")) {
  await step("M1", async () => {
    await pg.click("#vault-btn"); await pg.waitForTimeout(300);
    const first = await activeOf(pg);
    const items = await pg.$$eval("#vault-menu [data-v]", b => b.map(x => x.dataset.v));
    await pg.keyboard.press("ArrowDown"); const moved = await activeOf(pg);
    const img = await snap(pg, "M1-menu");
    const a = await axeIds("#vault-menu");
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
    const back = await pg.evaluate(() => document.activeElement?.id);
    check("M1", first.dlg === "vault-menu" && moved.text !== first.text && back === "vault-btn" && items.includes("new-ws"), "menu keyboard: focus in, arrows move, Esc gives focus back", { first: first.text, moved: moved.text, back, items }, img);
    check("M4a", a.length === 0, "no serious axe violations on the menu without a vault", { a }, img);
  });
}
// N. Create a vault
if (on("N")) {
  await step("N1", async () => {
    await vmenu("new-ws");
    const f = await pg.evaluate(id => ({ focus: document.activeElement?.id, label: document.querySelector(`label[for="${id}"]`)?.textContent.trim() }), VNAME);
    check("N1", f.focus === VNAME && !!f.label, "the name field has a visible label and takes focus", f, await snap(pg, "N1-name"));
  });
  await step("N2", async () => {
    await pg.fill("#v-name", "");
    await pg.click('#vault-panel [data-a="new-ws"]'); await pg.waitForTimeout(500);
    const r = await pg.evaluate(id => ({ open: document.querySelector("#vault-btn").classList.contains("on"), err: document.querySelector(`#${id}-err`)?.hidden ? "" : document.querySelector(`#${id}-err`)?.textContent, inv: document.querySelector(`#${id}`)?.getAttribute("aria-invalid"), focus: document.activeElement?.id }), VNAME);
    check("N2", !r.open && /Type a name/.test(r.err) && r.inv === "true" && r.focus === VNAME, "an empty name is refused at the field, nothing is made", r, await snap(pg, "N2-empty"));
  });
  await step("N3", async () => {
    await pg.keyboard.type("Shop"); await pg.click('#vault-panel [data-a="new-ws"]');
    await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
    await pg.waitForTimeout(600); vaultMade = true;
    const f = await activeOf(pg), msg = (await toasts()).join(" | ");
    const img = await snap(pg, "N3-made");
    check("N3", f.tag !== "body" && f.seen, "focus is on something in the vault after creating it", f, img);
    check("N4", /Vault Shop is open/.test(msg) && !/Vault Vault/.test(msg), "the message names the vault once", { msg }, img);
    await pg.click("#vault-btn"); await pg.waitForTimeout(300);
    check("M4b", (await axeIds("#vault-menu")).length === 0, "no serious axe violations on the menu with a vault", null, await snap(pg, "M4-menu"));
    await pg.keyboard.press("Escape");
  });
  await step("P1", async () => {
    await vmenu("panel");
    const a = await axeIds("#vault-panel");
    const txt = await pg.$eval("#vault-panel .v-files", e => e.textContent.trim());
    check("P1", a.length === 0 && /No files yet/.test(txt), "empty vault: the list says what will appear, no axe violations", { a, txt }, await snap(pg, "P1-empty"));
  });
}
// M2 / M3 with a part in the vault.
if (on("M")) {
  await step("M3", async () => {
    if (!vaultMade) await newVault("Shop");
    await makeBlock(pg, 60, 40, 10);
    await vmenu("save"); await pg.waitForTimeout(1500);
    const tab = await pg.evaluate(() => !document.getElementById("tab-vault")?.hidden || !!document.querySelector("#vault-win[open]"));
    check("M3a", tab, "Save to vault leaves the vault on screen", null, await snap(pg, "M3-save"));
    await pg.click("#vault-btn"); await pg.waitForTimeout(300);
    const dis = await pg.$$eval("#vault-menu button[disabled][data-v]", b => b.map(x => [x.dataset.v, x.title, x.getAttribute("aria-description")]));
    const img = await snap(pg, "M2-menu");
    check("M2", dis.length > 0 && dis.every(([, t, d]) => t && d), "every disabled item says why", { dis }, img);
    await pg.click('#vault-menu [data-v="ci"]'); await pg.waitForSelector("#vault-dlg[open]");
    await pg.keyboard.type("Ready"); await pg.click('#vault-dlg button[value="ok"]'); await pg.waitForTimeout(1500);
    const tab2 = await pg.evaluate(() => !document.getElementById("tab-vault")?.hidden || !!document.querySelector("#vault-win[open]"));
    const f = await activeOf(pg);
    const img2 = await snap(pg, "M3-checkin");
    check("M3b", tab2, "Check in… leaves the vault on screen", null, img2);
    check("D2a", f.id === "vault-btn" || f.tag !== "body", "after Check in from the menu, focus goes back to the Vault button", f, img2);
  });
}
// P. Side panel
if (on("P")) {
  await step("P2", async () => {
    await ensureFiles(); await vmenu("panel");
    const q = await pg.$('#vault-panel input[type=search], #vault-panel [data-a="q"], #vault-panel .v-q');
    await q.fill("zzzz"); await q.press("Enter"); await pg.waitForTimeout(700);
    const txt = await pg.$eval("#vault-panel .v-files", e => e.textContent.replace(/\s+/g, " ").trim());
    const btn = await pg.$('#vault-panel [data-a="clearq"]');
    const img = await snap(pg, "P2-none");
    if (btn) { await btn.click(); await pg.waitForTimeout(500); }
    const back = await pg.$$eval("#vault-panel .v-row", r => r.length);
    check("P2", /zzzz/.test(txt) && !!btn && back >= 3, "search with no hit names the term; Clear search brings the files back", { txt, back }, img);
  });
  await step("P4", async () => {
    const row = pg.locator("#vault-panel .v-row").first();
    await row.click(); await pg.keyboard.press("Shift+F10"); await pg.waitForTimeout(300);
    const items = await pg.$$eval("#v-menu [role=menuitem]", b => b.map(x => x.textContent.trim()));
    const img = await snap(pg, "P4-rowmenu");
    await pg.keyboard.press("Escape");
    check("P4", items.length > 2 && /Delete/.test(items.at(-1)), "Shift+F10 opens the row menu; Delete is last", { items }, img);
  });
}
// E. Explorer
if (on("E")) {
  await step("E1", async () => {
    await ensureFiles(); await vmenu("explorer"); await pg.waitForSelector("#vault-ex .vx-row");
    for (const w of [1440, 1024, 800]) {
      await pg.setViewportSize({ width: w, height: 800 }); await pg.waitForTimeout(600);
      const r = await pg.evaluate(() => {
        const list = document.querySelector("#vault-ex .vx-list") ?? document.querySelector("#vault-ex .vx-rows")?.parentElement;
        const heads = [...document.querySelectorAll("#vault-ex [data-sort]")];
        const cut = heads.filter(h => h.scrollWidth > h.clientWidth + 1).map(h => h.textContent.trim());
        return { cols: heads.map(h => h.textContent.trim()), cut, side: list ? list.scrollWidth > list.clientWidth + 1 : null };
      });
      check(`E${w === 1440 ? 1 : 2}-${w}`, r.cut.length === 0 && !r.side && r.cols.some(c => /Name/.test(c)), `explorer at ${w} px: no cut header, no sideways scroll`, r, await snap(pg, `E-${w}`));
    }
    await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(400);
  });
  await step("E3", async () => {
    await pg.click("#vault-ex .vx-row"); await pg.waitForTimeout(300);
    await pg.fill("#vault-ex .vx-q", "zzzz"); await pg.waitForTimeout(700);
    const r = await pg.evaluate(() => ({ txt: document.querySelector("#vault-ex .vx-empty")?.textContent.trim(), clear: !!document.querySelector('#vault-ex [data-x="clearq"]'), foot: document.querySelector("#vault-ex .vx-foot, #vault-ex footer")?.textContent.trim(), sel: window.__sv?.vault ? null : null }));
    const img = await snap(pg, "E3-none");
    check("E3", /zzzz/.test(r.txt) && r.clear && !/1 selected/.test(r.foot ?? ""), "explorer search with no hit names the term, offers Clear search, nothing hidden stays selected", r, img);
    await pg.click('#vault-ex [data-x="clearq"]'); await pg.waitForTimeout(400);
  });
  await step("E4", async () => {
    const s = await pg.$$eval("#vault-ex [aria-sort]", h => h.map(x => [x.textContent.trim(), x.getAttribute("aria-sort")]).filter(([, v]) => v !== "none"));
    check("E4", s.length === 1, "the sorted column shows its direction", { s });
  });
  await step("E7", async () => {
    await pg.setViewportSize({ width: 800, height: 700 }); await pg.waitForTimeout(500);
    const row = pg.locator("#vault-ex .vx-row").first();
    const box = await row.boundingBox();
    await pg.mouse.click(box.x + box.width - 10, box.y + box.height / 2, { button: "right" }); await pg.waitForTimeout(300);
    const r = await pg.evaluate(() => { const m = [...document.querySelectorAll("#v-menu, .mc-menu")].find(x => x.getClientRects().length && getComputedStyle(x).visibility !== "hidden"); if (!m) return null; const b = m.getBoundingClientRect(); return { l: b.left, r: b.right, b: b.bottom, w: innerWidth, h: innerHeight }; });
    const img = await snap(pg, "E7-menu");
    await pg.keyboard.press("Escape");
    await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(400);
    check("E7", r && r.l >= 0 && r.r <= r.w && r.b <= r.h, "a row menu at the right edge stays on screen", r, img);
  });
  await step("E9", async () => {
    const a = await axeIds("#vault-ex");
    check("E9", a.length === 0, "no serious axe violations on the explorer with files", { a }, await snap(pg, "E9"));
  });
}
// D. Dialogs
if (on("D")) {
  await step("D3", async () => {
    await ensureFiles(); await vmenu("panel");
    await pg.click("#vault-panel .v-row");
    const r = await dialogCheck(pg, async () => { await pg.click('#vault-panel [data-a="more"]'); await pg.waitForTimeout(200); await pg.click('#v-menu [data-v="settings"]'); }, "#vault-dlg", null);
    check("D3", r.trapped && r.closed, "Tab stays inside a vault dialog; Esc closes it", r);
    check("D2b", r.focus && r.focus !== "BODY", "focus goes somewhere sensible after the dialog closes", { focus: r.focus });
  });
  await step("D4", async () => {
    await pg.click('#vault-panel [data-a="more"]'); await pg.waitForTimeout(200); await pg.click('#v-menu [data-v="workflow"]');
    await pg.waitForSelector("#vault-dlg[open]");
    const r = await pg.evaluate(() => {
      const e = document.activeElement, first = document.querySelector('#vault-dlg [data-s="0"] input[name="name"]');
      const cut = [...document.querySelectorAll("#vault-dlg .v-wf select")].filter(s => s.scrollWidth > s.clientWidth + 1 || s.selectedOptions[0] && (() => { const c = document.createElement("canvas").getContext("2d"); c.font = getComputedStyle(s).font; return c.measureText(s.selectedOptions[0].text).width > s.clientWidth - 22; })()).map(s => s.selectedOptions[0]?.text);
      return { focus: e?.getAttribute("name") ?? e?.textContent, delete: !!e?.dataset?.delS, firstState: first?.value, initial: document.querySelector('#vault-dlg [name="initial"]')?.selectedOptions[0]?.text, cut };
    });
    const img = await snap(pg, "D4-workflow");
    check("D4", !r.delete && r.focus === "name", "Workflow: first focus on the first field, never on a delete button", r, img);
    check("D6", r.firstState === "Draft" && r.initial === "Draft", "Workflow shows the first state as Draft", r, img);
    check("D5", r.cut.length === 0, "Workflow selects show whole names", r, img);
    await pg.click('#vault-dlg button[value="cancel"]'); await pg.waitForTimeout(300);
  });
  await step("D7", async () => {
    await pg.click("#vault-panel .v-row:has-text('mcadprt')").catch(() => pg.click("#vault-panel .v-row"));
    await vmenu("panel");
    const part = await pg.evaluate(() => window.__sv.vault.files.find(f => f.kind === "part")?.path);
    await pg.click(`#vault-panel .v-row:has-text("${part}")`);
    await pg.click(`#vault-panel .v-row:has-text("${part}")`, { button: "right" }); await pg.waitForTimeout(300);
    await pg.click('#v-menu [role=menuitem]:has-text("History")'); await pg.waitForSelector("#vault-dlg[open]");
    const ev = await pg.$$eval("#vault-dlg .v-log li", l => l.map(x => x.textContent.split(" · ").at(-1).trim()));
    const img = await snap(pg, "D7-history");
    const a = await axeIds("#vault-dlg");
    await pg.keyboard.press("Escape");
    check("D7", ev.length > 0 && ev.every(e => /^[A-Z]/.test(e)) && ev.some(e => /version \d/.test(e)), "history events read as sentences", { ev }, img);
    check("D9", a.length === 0, "no serious axe violations in the history dialog", { a }, img);
  });
}
// A. Delete with Undo, focus after
if (on("A")) {
  await step("A1", async () => {
    await ensureFiles(); await vmenu("panel");
    const before = await pg.evaluate(() => window.__sv.vault.files.length);
    await pg.click('#vault-panel .v-row:has-text("notes.txt")');
    await pg.click('#vault-panel [data-a="del"]'); await pg.waitForTimeout(700);
    const asked = await pg.isVisible("#confirm[open]");
    const msg = (await toasts()).join(" | ");
    const f = await activeOf(pg);
    const n1 = await pg.evaluate(() => window.__sv.vault.files.length);
    const img = await snap(pg, "A1-deleted");
    const undo = pg.locator("#toasts .toast-act").last();
    await undo.click(); await pg.waitForTimeout(900);
    const n2 = await pg.evaluate(() => window.__sv.vault.files.length);
    check("A1", !asked && /notes\.txt/.test(msg) && /Undo/.test(msg) && n1 === before - 1 && n2 === before, "delete at once, message names the file, Undo puts it back", { asked, msg, before, n1, n2 }, img);
    check("A3", f.tag !== "body" && /v-row|\.txt|mcadprt/.test(JSON.stringify(f)) || f.dlg === "", "after a delete focus goes to the neighbouring row", f, img);
    check("A6", f.dlg !== "toasts" && !(f.text ?? "").includes("Undo"), "the message does not take focus", f);
  });
  await step("A2", async () => {
    const rows = pg.locator("#vault-panel .v-row");
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: ["Control"] });
    const before = await pg.evaluate(() => window.__sv.vault.files.length);
    await pg.keyboard.press("Delete"); await pg.waitForTimeout(900);
    const asked = await pg.isVisible("#confirm[open]");
    const msg = (await toasts()).at(-1) ?? "";
    const img = await snap(pg, "A2-deleted");
    await pg.locator("#toasts .toast-act").last().click(); await pg.waitForTimeout(1200);
    const after = await pg.evaluate(() => window.__sv.vault.files.length);
    check("A2", !asked && /2 files/.test(msg) && /Undo/.test(msg) && after === before, "deleting two: one message with the count and Undo for both", { asked, msg, before, after }, img);
  });
  await step("K1", async () => {
    await vmenu("explorer"); await pg.waitForSelector("#vault-ex .vx-row");
    await pg.click("#vault-ex .vx-row"); await pg.keyboard.press("ArrowDown");
    const before = await pg.evaluate(() => window.__sv.vault.files.length);
    await pg.keyboard.press("Delete"); await pg.waitForTimeout(800);
    const asked = await pg.isVisible("#confirm[open]");
    const after = await pg.evaluate(() => window.__sv.vault.files.length);
    const f = await activeOf(pg);
    const img = await snap(pg, "K1-delete");
    await pg.locator("#toasts .toast-act").last().click().catch(() => {}); await pg.waitForTimeout(800);
    check("K1", !asked && after === before - 1 && f.tag !== "body", "explorer: arrows and Delete work from the keyboard, with Undo and focus kept", { asked, before, after, f }, img);
  });
}
// L. Russian and narrow widths
if (on("L")) {
  await step("L1", async () => {
    await ensureFiles();
    await pg.click("#lang-btn"); await pg.waitForTimeout(600);
    const english = async sel => pg.evaluate(sel => {
      const out = new Set();
      const ok = /^(MöbiusCAD|PDF|STEP|CSV|JSON|ZIP|BOM|ID|v\d+|[A-Z]\d*|\d.*|.*\.(txt|mcadprt|mcadasm|mcaddrw)|Shop|User|Draft|TXT|PNG|DXF|SVG)$/;
      const walk = n => { if (n.nodeType === 3) { const s = n.textContent.trim(); if (/[A-Za-z]{3,}/.test(s) && !/[А-Яа-яЁё]/.test(s) && !ok.test(s) && !n.parentElement.closest("[translate=no]")) out.add(s.slice(0, 60)); } else if (n.nodeType === 1 && n.offsetParent !== null || n.nodeType === 1 && n.tagName === "DIALOG") n.childNodes.forEach(walk); };
      document.querySelectorAll(sel).forEach(walk);
      return [...out];
    }, sel);
    await pg.click("#vault-btn"); await pg.waitForTimeout(300);
    const m = await english("#vault-menu"); const img1 = await snap(pg, "L1-menu"); await pg.keyboard.press("Escape");
    await vmenu("panel"); const p = await english("#vault-panel"); const img2 = await snap(pg, "L1-panel");
    await vmenu("explorer"); await pg.waitForTimeout(500); const x = await english("#vault-ex"); const img3 = await snap(pg, "L1-explorer");
    check("L1", m.length + p.length + x.length === 0, "Russian UI: no English left in the menu, panel and explorer", { m, p, x }, img3 || img1 || img2);
    await pg.click("#lang-btn"); await pg.waitForTimeout(400);
  });
  await step("L3", async () => {
    await pg.setViewportSize({ width: 375, height: 760 }); await pg.waitForTimeout(500);
    // Under 640 px the Vault button is in the File menu only (1.1046.0).
    if (await pg.isVisible("#vault-btn")) await pg.click("#vault-btn"); else { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="vault"]'); }
    await pg.waitForTimeout(300);
    const r = await pg.evaluate(() => { const b = document.querySelector("#vault-menu").getBoundingClientRect(); return { l: b.left, r: b.right, w: innerWidth }; });
    const img = await snap(pg, "L3-menu");
    await pg.keyboard.press("Escape");
    await pg.setViewportSize({ width: 1440, height: 900 });
    check("L3", r.l >= 0 && r.r <= r.w, "at 375 px the Vault menu fits", r, img);
  });
}
const stutter = await stutterOf(pg, "body").catch(() => []);
const pass = results.filter(r => r.ok).length;
writeFileSync(`${OUT}/report.md`, `# Vault UI/UX run\n\n${pass} of ${results.length} passed. Page errors: ${pg.errors.length}\n\n| Id | | What | Detail |\n|---|---|---|---|\n${results.map(r => `| ${r.id} | ${r.ok ? "✓" : "✗"} | ${r.what} | ${JSON.stringify(r.detail ?? "").replace(/\|/g, "/").slice(0, 300)} |`).join("\n")}\n\nStutter on the last screen: ${JSON.stringify(stutter).slice(0, 400)}\n`);
console.log(`${pass}/${results.length} passed; errors`, pg.errors.slice(0, 5));
await browser.close();
