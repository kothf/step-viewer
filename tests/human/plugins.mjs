// Plugins by hand (FRS-scripting AT-SC3-2, 3, 5, 6, 7): every step is a click or key press.
// PL-1 a macro exported as a plugin downloads a .mcadplugin; PL-2 opening it asks to be trusted (Cancel installs nothing,
// Install adds the Macros tab); PL-3 a plugin with values: a bad value is refused under its field, a good one runs in one
// undo step and is offered again next time; PL-4 keyboard: Esc cancels the values window, focus goes back to the button;
// PL-5 File ▸ Plugins…: off hides the command, remove + Undo; PL-6 Russian: no English left, axe finds nothing serious.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { open, snap, check, finish, idle, OUT } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("plugins");
await pg.evaluate(() => { localStorage.removeItem("mc:macros"); localStorage.removeItem("mc:plugins"); });
const dir = join(OUT, "plugins-files");
mkdirSync(dir, { recursive: true });
const plg = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.plugins())));
const newPart = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
};
const partFacts = () => pg.evaluate(() => ({ v: window.__sv.model.last()?.props?.volume ?? 0, label: window.__sv.model.store.undoLabel }));
const pickFile = async path => {
  const chooser = pg.waitForEvent("filechooser");
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="plugins"]');
  await pg.waitForSelector("#plg-dlg[open]");
  await pg.click("#plg-dlg [data-a=install]");
  await (await chooser).setFiles(path);
};

// PL-1: a macro, Export as plugin…
await newPart();
await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-dlg [data-a=name]", { clickCount: 3 });
await pg.keyboard.type("Box 20");
await pg.click("#mac-code");
await pg.keyboard.press("Control+A");
await pg.keyboard.type("const p = part;\nconst s = p.sketch(\"XY\");\ns.rect(0, 0, 20, 20);\np.extrude(s, 20);\n");
const dl = pg.waitForEvent("download");
await pg.click("#mac-dlg [data-a=plugin]");
const file = await dl;
const boxPath = join(dir, file.suggestedFilename());
await file.saveAs(boxPath);
const out1 = await pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent);
const img1 = await snap(pg, "exported");
check("PL-1", /\.mcadplugin$/.test(boxPath) && /Saved/.test(out1), "a macro exported as a plugin downloads a .mcadplugin and says what to do with it", { file: file.suggestedFilename(), out1 }, img1);
await pg.click("#mac-dlg [data-a=close]");

// PL-2: Cancel installs nothing; Install adds the Macros tab with the command.
await pickFile(boxPath);
await pg.waitForSelector("#plg-trust[open]");
const trust = await pg.evaluate(() => ({ text: document.querySelector("#plg-trust").textContent, focus: document.activeElement?.textContent }));
await pg.keyboard.press("Escape");
const afterCancel = await plg();
const chooser2 = pg.waitForEvent("filechooser");
await pg.click("#plg-dlg [data-a=install]");
await (await chooser2).setFiles(boxPath);
await pg.waitForSelector("#plg-trust[open]");
const imgTrust = await snap(pg, "trust");
await pg.click("#plg-trust [data-a=ok]");
await pg.click("#plg-dlg [data-a=close]").catch(() => {});
await pg.click('#cm-tabs [data-cm="macros"]');
const tab = await pg.evaluate(() => [...document.querySelectorAll("#mac-tools .plg-b")].map(b => b.textContent.trim()));
await newPart();
await pg.click('#cm-tabs [data-cm="macros"]');
await pg.locator("#mac-tools .plg-b", { hasText: "Box 20" }).click();
for (let i = 0; i < 300 && (await plg()).runs < 1; i++) await pg.waitForTimeout(100);
await idle(pg);
const box = await partFacts();
const img2 = await snap(pg, "installed");
check("PL-2", afterCancel.installs === 0 && /Box 20/.test(trust.text) && /Cancel/.test(trust.focus ?? "") && tab.some(t => /Box 20/.test(t)) && Math.abs(box.v - 8000) < 1e-3 && box.label === "Macro: Box 20",
  "Cancel installs nothing; Install adds the Macros tab and its button builds the box in one undo step", { trust: trust.text.slice(0, 160), focus: trust.focus, tab, box }, img2 ?? imgTrust);

// PL-3: a plugin with values.
const platePath = join(dir, "plates.mcadplugin");
writeFileSync(platePath, JSON.stringify({ format: "mobiuscad-plugin", version: 1, name: "Plates", release: "2", author: "Hands-on", description: "Flat plates",
  commands: [{ id: "plate", label: "Plate", icon: "▭", params: [
    { id: "w", label: "Width", kind: "length", default: 40, min: 1 },
    { id: "t", label: "Thickness", kind: "length", default: 5, min: 0.5, max: 50 },
    { id: "round", label: "Round corners", kind: "check", default: false }],
  script: "const p = part; const s = p.sketch('XY'); s.rect(0, 0, mc.params.w, 30); p.extrude(s, mc.params.t); log(mc.params.round ? 'round' : 'square');" }] }));
await pickFile(platePath);
await pg.waitForSelector("#plg-trust[open]");
await pg.click("#plg-trust [data-a=ok]");
await pg.click("#plg-dlg [data-a=close]").catch(() => {});
await newPart();
await pg.click('#cm-tabs [data-cm="macros"]');
await pg.locator("#mac-tools .plg-b", { hasText: "Plate" }).click();
await pg.waitForSelector("#plg-params[open]");
await pg.fill('#plg-params [data-p="t"]', "80");
await pg.keyboard.press("Enter");
const bad = await pg.evaluate(() => ({ open: !!document.querySelector("#plg-params[open]"), msg: document.querySelector('.plg-bad[data-for="t"]').textContent, focus: document.activeElement?.dataset.p }));
const img3a = await snap(pg, "bad-value");
await pg.fill('#plg-params [data-p="w"]', "6 cm");
await pg.fill('#plg-params [data-p="t"]', "4");
await pg.click("#plg-params .row.end [data-a=ok]");
for (let i = 0; i < 300 && (await plg()).runs < 2; i++) await pg.waitForTimeout(100);
await idle(pg);
const plate = await partFacts();
await pg.locator("#mac-tools .plg-b", { hasText: "Plate" }).click();
await pg.waitForSelector("#plg-params[open]");
const again = await pg.evaluate(() => ({ w: document.querySelector('[data-p="w"]').value, t: document.querySelector('[data-p="t"]').value }));
const img3 = await snap(pg, "values-again");
check("PL-3", bad.open && /At most/.test(bad.msg) && bad.focus === "t" && Math.abs(plate.v - 60 * 30 * 4) < 1e-3 && plate.label === "Macro: Plate" && again.w === "60" && again.t === "4",
  "a value over the limit is refused under its field; good values build the plate in one undo step and are offered again", { bad, plate, again }, img3 ?? img3a);

// PL-4: Esc closes the values window, nothing runs, focus goes back to the Plate button.
await pg.keyboard.press("Escape");
const esc = await pg.evaluate(() => ({ open: !!document.querySelector("#plg-params[open]"), focus: document.activeElement?.textContent?.trim() }));
const runs4 = (await plg()).runs;
check("PL-4", !esc.open && /Plate/.test(esc.focus ?? "") && runs4 === 2, "Esc closes the values window without running and gives the focus back to the button", { esc, runs4 });

// PL-5: File ▸ Plugins…: turn Plates off, remove Box 20, Undo.
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="plugins"]');
await pg.waitForSelector("#plg-dlg[open]");
const rows = await pg.evaluate(() => [...document.querySelectorAll("#plg-dlg .plg-item b")].map(b => b.textContent));
await pg.locator("#plg-dlg .plg-item", { hasText: "Plates" }).locator("[data-a=toggle]").uncheck();
const offBtns = await pg.evaluate(() => [...document.querySelectorAll("#mac-tools .plg-b")].map(b => b.textContent.trim()));
await pg.locator("#plg-dlg .plg-item", { hasText: "Box 20" }).locator("[data-a=remove]").click();
const removed = await pg.evaluate(() => [...document.querySelectorAll("#plg-dlg .plg-item b")].map(b => b.textContent));
const img5 = await snap(pg, "plugins-window");
await pg.click("#plg-dlg .plg-undo [data-a=undo]");
await pg.waitForTimeout(200);
const back = await pg.evaluate(() => [...document.querySelectorAll("#plg-dlg .plg-item b")].map(b => b.textContent));
check("PL-5", rows.length === 2 && !offBtns.some(t => /Plate/.test(t)) && offBtns.some(t => /Box 20/.test(t)) && removed.join() === "Plates" && back.length === 2,
  "off hides a plugin's command; remove takes it away and Undo brings it back", { rows, offBtns, removed, back }, img5);
await pg.locator("#plg-dlg .plg-item", { hasText: "Plates" }).locator("[data-a=toggle]").check();
await pg.click("#plg-dlg [data-a=close]");

// PL-6: Russian.
await pg.click("#lang-btn");
await pg.waitForTimeout(300);
await pg.click('#cm-tabs [data-cm="macros"]');
const ruBar = await pg.evaluate(() => [...document.querySelectorAll("#mac-tools [data-plg-a], #cm-tabs [data-cm=macros]")].map(e => e.textContent.trim()));
await pg.locator("#mac-tools .plg-b", { hasText: "Plate" }).click();
await pg.waitForSelector("#plg-params[open]");
const axeP = await axeOf(pg, "#plg-params");
const ruParams = await pg.evaluate(() => [...document.querySelectorAll("#plg-params button, #plg-params .plg-from")].map(e => (e.getAttribute("aria-label") ?? e.textContent).replace(/Plate|Plates/g, "").trim()));
await pg.keyboard.press("Escape");
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="plugins"]');
await pg.waitForSelector("#plg-dlg[open]");
const axeD = await axeOf(pg, "#plg-dlg");
const ruDlg = await pg.evaluate(() => { const d = document.querySelector("#plg-dlg"); const c = d.cloneNode(true); c.querySelectorAll("[translate=no]").forEach(e => e.remove()); return [c.textContent.trim(), ...[...c.querySelectorAll("[aria-label]")].map(e => e.getAttribute("aria-label").replace(/Plates|Box 20/g, ""))]; });
const img6 = await snap(pg, "plugins-ru");
await pg.click("#plg-dlg [data-a=close]");
const left = [...ruBar, ...ruParams, ...ruDlg].filter(x => /[A-Za-z]{3,}/.test(x));
check("PL-6", left.length === 0 && axeP.length === 0 && axeD.length === 0, "Russian: the Macros tab, the values window and Plugins… have no English left; axe finds nothing serious", { left, axeP, axeD }, img6);
await pg.click("#lang-btn");
await finish(browser, pg);
