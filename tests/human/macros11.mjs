// Custom features by hand (FRS-scripting 15.8, AT-SC11-5): every step is a click or key press.
// MA-46 a plugin's feature command adds one custom feature on top of a block made by an ordinary command;
// MA-47 a double-click asks the values again and runs the script once more as one undo step, Ctrl+Z puts the old output back;
// MA-48 with the plugin turned off an edit says so and the feature keeps its output;
// MA-49 saved and opened again with the plugin removed, the part is the same.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { open, snap, check, finish, idle, OUT, saveModel, openFiles } from "./lib.mjs";

const { browser, pg } = await open("macros11");
await pg.evaluate(() => { localStorage.removeItem("mc:macros"); localStorage.removeItem("mc:plugins"); });
const dir = join(OUT, "macros11-files");
mkdirSync(dir, { recursive: true });
const plgPath = join(dir, "bosses.mcadplugin");
writeFileSync(plgPath, JSON.stringify({ format: "mobiuscad-plugin", version: 1, name: "Bosses", release: "1", author: "Hands-on", description: "A block and round bosses on it",
  commands: [
    { id: "block", label: "Block", icon: "▭", script: "const p = mc.part; const s = p.sketch('XY'); s.rect(0, 0, 80, 40); p.extrude(s, { depth: 10, name: 'Block' });" },
    { id: "boss", label: "Boss", icon: "◯", feature: true, params: [
      { id: "r", label: "Radius", kind: "length", default: 10, min: 1 },
      { id: "h", label: "Height", kind: "length", default: 5, min: 0.5 }],
    script: "const p = mc.part; const s = p.sketch(p.feature('Block').face('top')); s.circle(0, 0, mc.params.r); p.extrude(s, mc.params.h);" }] }));

const facts = () => pg.evaluate(() => {
  const m = window.__sv.model, f = m.store?.doc.features.find(g => g.type === "custom");
  return { v: m.last()?.props?.volume ?? 0, run: m.customRunning, busy: !document.querySelector("#mc-busy").hidden, n: f?.made.length ?? 0, error: f?.error ?? "", id: f?.id ?? "",
    label: m.store?.undoLabel ?? "", rows: [...document.querySelectorAll("#mc-tree .ft-row")].map(r => r.textContent.trim()), status: m.last()?.statuses?.[f?.id ?? ""]?.message ?? "" };
});
const settled = async v => {
  let s = await facts();
  for (let i = 0; i < 900 && (s.run || s.busy || Math.abs(s.v - v) > 1e-3); i++) { await pg.waitForTimeout(100); s = await facts(); }
  return s;
};
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent.trim()));
const plugins = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="plugins"]');
  await pg.waitForSelector("#plg-dlg[open]");
};

// MA-46: install, Block, then Boss with its defaults.
const chooser = pg.waitForEvent("filechooser");
await plugins();
await pg.click("#plg-dlg [data-a=install]");
await (await chooser).setFiles(plgPath);
await pg.waitForSelector("#plg-trust[open]");
await pg.click("#plg-trust [data-a=ok]");
await pg.click("#plg-dlg [data-a=close]").catch(() => {});
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await pg.click('#cm-tabs [data-cm="macros"]');
await pg.locator("#mac-tools .plg-b", { hasText: "Block" }).click();
const blk = await settled(32000);
await pg.locator("#mac-tools .plg-b", { hasText: "Boss" }).click();
await pg.waitForSelector("#plg-params[open]");
await pg.keyboard.press("Enter");
const r10h5 = 32000 + Math.PI * 100 * 5;
const added = await settled(r10h5);
const img1 = await snap(pg, "added");
check("MA-46", Math.abs(blk.v - 32000) < 1e-3 && Math.abs(added.v - r10h5) < 1e-2 && added.n === 2 && !added.error && added.label === "Add Boss1" && added.rows.some(r => /Boss1/.test(r)),
  "the feature command adds one tree row, Boss1, whose script output stands on the block, as one undo step", { blk: blk.v, added }, img1);

// MA-47: double-click, Height 7.5, Enter; Ctrl+Z.
await pg.dblclick(`#mc-tree .ft-row[data-id="${added.id}"]`);
await pg.waitForSelector("#plg-params[open]");
const shown = await pg.evaluate(() => ({ r: document.querySelector('[data-p="r"]').value, h: document.querySelector('[data-p="h"]').value }));
await pg.fill('#plg-params [data-p="h"]', "7.5");
await pg.keyboard.press("Enter");
const r10h75 = 32000 + Math.PI * 100 * 7.5;
const edited = await settled(r10h75);
const img2 = await snap(pg, "edited");
await pg.evaluate(() => document.activeElement?.blur());
await pg.keyboard.press("Control+z");
const undone = await settled(r10h5);
check("MA-47", shown.r === "10" && shown.h === "5" && Math.abs(edited.v - r10h75) < 1e-2 && edited.label === "Edit Boss1" && Math.abs(undone.v - r10h5) < 1e-2 && undone.label === "Add Boss1" && !undone.error,
  "a double-click shows the values it was made with; a new height runs it again as one step and Ctrl+Z puts the old boss back", { shown, edited, undone }, img2);

// MA-48: plugin off, double-click: a warning, the output stays.
await plugins();
await pg.locator("#plg-dlg .plg-item", { hasText: "Bosses" }).locator("[data-a=toggle]").uncheck();
await pg.click("#plg-dlg [data-a=close]");
await pg.dblclick(`#mc-tree .ft-row[data-id="${added.id}"]`);
await pg.waitForTimeout(600);
const off = { ...(await facts()), params: await pg.isVisible("#plg-params[open]"), toasts: await toasts() };
const img3 = await snap(pg, "plugin-off");
check("MA-48", !off.params && off.toasts.some(x => /Bosses is turned off\. Turn it on/.test(x)) && Math.abs(off.v - r10h5) < 1e-2 && !off.error,
  "with the plugin turned off an edit says so and the feature keeps the geometry it made", off, img3);

// MA-49: save, remove the plugin, open the file again.
const path = await saveModel(pg, dir, "Bossed");
await plugins();
await pg.locator("#plg-dlg .plg-item", { hasText: "Bosses" }).locator("[data-a=remove]").click();
await pg.click("#plg-dlg [data-a=close]");
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await openFiles(pg, [path]);
const back = await settled(r10h5);
const img4 = await snap(pg, "reopened");
check("MA-49", Math.abs(back.v - r10h5) < 1e-2 && back.n === 2 && !back.error && back.rows.some(r => /Boss1/.test(r)) && !/Could not run/.test(back.status),
  "saved and opened again without the plugin, the part has the same boss and no warning", { path, back }, img4);
await finish(browser, pg);
