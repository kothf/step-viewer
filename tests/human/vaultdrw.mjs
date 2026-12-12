// Drawings in the vault (1.932.0): a drawing opened from the vault by itself keeps the vault for its model and
// its Save. Real clicks and keys on the packaged app, window.__sv only read.
//   VD-1 new drawing of a vault part: Save puts it beside the part, nothing is downloaded
//   VD-2 the drawing opened alone from the vault: Model opens the vault's part (tied, chip in the header)
//   VD-3 back in the drawing: Save writes the vault's working copy, nothing is downloaded
//   VD-4 the drawing window shows the vault state (chip beside the name, on its tab)
//   VD-6 checked in from the drawing (File ▸ Vault… ▸ Check in…): a read-only bar says why and offers Check out;
//        Save says the same with a Check out button; Check out on the bar makes it editable again
//   VD-5 the desktop app (html.desktop) shows no second File menu in the header or the drawing bar
import { writeFileSync } from "node:fs";
import { open, snap, check, makeBlock, results, OUT, idle } from "./lib.mjs";
const { browser, pg } = await open("vdrw");
const vname = "Drw";
let downloads = 0;
pg.on("download", () => { downloads++; });
const toasts = () => pg.$$eval("#toasts .toast", t => t.map(x => x.textContent.replace(/\s+/g, " ").trim()));
const vmenu = async id => {
  if (await pg.isVisible("#vault-menu")) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); }
  await pg.click("#vault-btn");
  await pg.waitForSelector(`#vault-menu [data-v="${id}"]`);
  await pg.click(`#vault-menu [data-v="${id}"]`);
  await pg.waitForTimeout(600);
};
const files = () => pg.evaluate(() => { const p = window.__sv.vault, v = p.vault; return v ? p.files.filter(f => !f.deleted).map(f => ({ id: f.id, path: f.path, n: v.latest(f).n, co: !!f.checkout })) : []; });
const live = () => pg.evaluate(() => {
  const s = window.__sv, drw = document.getElementById("app").classList.contains("drawing");
  return { drawing: drw, part: s.modeller.active ? s.modeller.store.doc.id : "", partTie: s.modeller.vault?.id ?? "", drwTie: s.drawing.vault?.id ?? "", chip: document.querySelector("#doc-vault")?.textContent.trim() ?? "", tabs: [...document.querySelectorAll("#doc-tabs [data-dt]")].map(x => x.textContent.trim()) };
});
const row = name => `#vault-panel .v-row:has(.v-name:text-is("${name}"))`;
const drwLoaded = () => pg.waitForFunction(() => window.__sv.drw?.loaded?.(), null, { timeout: 120000 });
const closeTabs = async () => {
  for (let i = 0; i < 6; i++) {
    const x = await pg.$("#doc-tabs [data-dtx]");
    if (!x) break;
    await x.click(); await pg.waitForTimeout(500);
    for (const b of await pg.$$('dialog[open] button[value="close"], dialog[open] [data-a="ok"], dialog[open] button[value="discard"]')) await b.click().catch(() => {});
    await pg.waitForTimeout(400);
  }
};
const step = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, "step threw", { e: e.message.split("\n")[0] }, await snap(pg, `${id}-err`)); } };

await step("VD-1", async () => {
  await vmenu("new-ws");
  await pg.fill("#v-name", vname);
  await pg.click('#vault-panel [data-a="new-ws"]');
  await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
  await makeBlock(pg, 60, 40, 10);
  await vmenu("save"); await pg.waitForTimeout(1500);
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-drawing"]');
  await drwLoaded(); await pg.waitForTimeout(800);
  await pg.click('#drw [data-a="std3"]').catch(async () => { await pg.click('#drw [data-ctab="layout"]'); await pg.click('#drw [data-a="std3"]'); });
  await pg.waitForTimeout(3000);
  await pg.click('#drw [data-a="save"]');
  await pg.waitForTimeout(800);
  if (await pg.isVisible("#name-dlg[open]")) await pg.keyboard.press("Enter");
  await pg.waitForTimeout(2500);
  const f = await files(), l = await live();
  check("VD-1", f.some(x => /\.mcaddrw$/.test(x.path)) && !!l.drwTie && downloads === 0, "new drawing of a vault part: Save puts it beside the part, nothing is downloaded", { f, l, downloads, toasts: await toasts() }, await snap(pg, "VD-1"));
});

await step("VD-2", async () => {
  // everything closed and the page loaded again: the vault's drawing is then opened by itself
  pg.on("dialog", d => d.accept());
  await pg.reload();
  await pg.waitForFunction(() => window.__sv);
  await pg.waitForTimeout(1200);
  await pg.click("#vault-btn");
  await pg.click(`#vault-menu [data-v="ws:${vname}"]`);
  await pg.waitForTimeout(1500);
  await closeTabs();
  if (!(await pg.isVisible("#vault-panel .v-files"))) await vmenu("panel");
  const f = await files(), part = f.find(x => /\.mcadprt$/.test(x.path)), drw = f.find(x => /\.mcaddrw$/.test(x.path));
  await pg.dblclick(row(drw.path.split("/").pop()));
  await drwLoaded(); await pg.waitForTimeout(1500);
  const before = await live();
  await pg.click('#drw [data-a="back"]');
  await idle(pg); await pg.waitForTimeout(2500);
  const l = await live();
  check("VD-2", before.drawing && before.drwTie === drw.id && !l.drawing && l.partTie === part.id && /v\d/.test(l.chip), "Model in a drawing opened from the vault opens the vault's part, tied to it", { before, l, part: part.id }, await snap(pg, "VD-2"));
});

await step("VD-3", async () => {
  const tab = await pg.$('#doc-tabs [data-dt]:has-text("mcaddrw"), #doc-tabs [data-dt]:has-text("Drawing")') ?? (await pg.$$("#doc-tabs [data-dt]")).find(Boolean);
  const names = await pg.$$eval("#doc-tabs [data-dt]", b => b.map(x => x.textContent.trim()));
  if (tab) await tab.click();
  await pg.waitForTimeout(1500);
  if (!(await live()).drawing) { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="open-drawing"]'); await pg.waitForTimeout(2500); }
  const d0 = downloads, n0 = (await toasts()).length;
  await pg.click('#drw [data-a="save"]');
  await pg.waitForTimeout(2500);
  const l = await live(), msg = (await toasts()).slice(n0).join(" | ");
  check("VD-3", l.drawing && !!l.drwTie && downloads === d0 && /Saved/.test(msg), "Save in the vault's drawing writes the vault's copy, nothing is downloaded", { l, names, msg, downloads }, await snap(pg, "VD-3"));
});

await step("VD-4", async () => {
  const d = await pg.evaluate(() => {
    const c = document.querySelector("#drw .drw-vault"), n = document.querySelector("#drw .drw-name");
    return { chip: c && !c.hidden ? c.textContent.trim() : "", cut: c ? c.scrollWidth > c.clientWidth + 1 : true, tip: c?.title ?? "", name: n?.textContent.trim() ?? "", tabs: [...document.querySelectorAll("#doc-tabs [data-dt]")].map(x => x.textContent.trim()) };
  });
  check("VD-4", /v\d/.test(d.chip) && !d.cut && d.tip.length > d.chip.length && !/ · v\d/.test(d.name) && d.tabs.some(x => /mcaddrw.* · v\d/.test(x)), "the drawing window shows the vault state whole in a chip with a tooltip, and on its tab", d, await snap(pg, "VD-4"));
});

await step("VD-6", async () => {
  await pg.click("#drw .drw-file");
  await pg.click('#file-menu [data-f="vault"]');
  await pg.waitForSelector('#vault-menu [data-v="ci"]');
  await pg.click('#vault-menu [data-v="ci"]'); await pg.waitForSelector("#vault-dlg[open]");
  await pg.keyboard.type("Ready"); await pg.click('#vault-dlg button[value="ok"]'); await pg.waitForTimeout(2000);
  for (let i = 0; i < 3 && await pg.isVisible("dialog[open]"); i++) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); }
  const bar = () => pg.evaluate(() => { const b = document.querySelector("#drw #drw-ro"); return b ? { text: b.querySelector("span").textContent.trim(), co: !!b.querySelector("button"), role: b.getAttribute("role") } : null; });
  const b1 = await bar(), img1 = await snap(pg, "VD-6-readonly");
  const d0 = downloads, n0 = (await toasts()).length;
  await pg.click('#drw [data-a="save"]'); await pg.waitForTimeout(1200);
  const t1 = (await toasts()).slice(n0).join(" | "), act = await pg.$$eval("#toasts .toast .toast-act", b => b.map(x => x.textContent.trim()));
  const img2 = await snap(pg, "VD-6-save");
  await pg.click("#drw-ro button"); await pg.waitForTimeout(2000);
  const b2 = await bar(), ro = await pg.evaluate(() => window.__sv.drawing.vault?.readOnly);
  check("VD-6a", !!b1 && /Read-only: the file is checked in/.test(b1.text) && b1.co && b1.role === "status", "a checked-in vault drawing says it is read-only under the top bar and offers Check out", { b1 }, img1);
  check("VD-6b", downloads === d0 && /read-only/i.test(t1) && act.includes("Check out"), "Save on a read-only vault drawing says why and offers Check out; nothing is downloaded", { t1, act }, img2);
  check("VD-6c", !b2 && ro === false, "Check out on the bar makes the drawing editable; the bar goes", { b2, ro }, await snap(pg, "VD-6-out"));
});

await step("VD-5", async () => {
  const shown = await pg.evaluate(() => {
    const vis = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== "none"; };
    const web = [vis("#file-btn"), vis(".drw-file")];
    // what the desktop shell's page looks like: the class the desktop app sets on <html>
    document.documentElement.classList.add("desktop");
    const desk = [vis("#file-btn"), vis(".drw-file")];
    document.documentElement.classList.remove("desktop");
    return { web, desk };
  });
  check("VD-5", shown.web.every(Boolean) && !shown.desk.some(Boolean), "the desktop app shows no second File menu (header and drawing bar); the web app keeps both", shown, await snap(pg, "VD-5"));
});

writeFileSync(`${OUT}/vaultdrw-report.md`, `# Drawings in the vault\n\n${results.map(r => `- ${r.ok ? "PASS" : "FAIL"} ${r.id}: ${r.what} ${r.detail ? "`" + JSON.stringify(r.detail).slice(0, 600) + "`" : ""}`).join("\n")}\n`);
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
