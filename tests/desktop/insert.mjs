// Insert component in the installed app (rows I20 to I26 of docs/desktop-tests.md): from a file through the system's
// dialog, and from the documents open in other tabs. PART=<file.mcadprt> and STEP=<file.step>.
import { execSync } from "node:child_process";
import { resolve } from "node:path";
import { App, sleep, x, key, shot, row, report, page } from "./lib.mjs";

const PART = resolve(process.env.PART || "/mnt/project-files/tests/drw/Plate.mcadprt");
const STEP = resolve(process.env.STEP || "node_modules/occt-import-js/test/testfiles/cube-units/cube-mm.step");
const stem = p => p.split("/").pop().replace(/\.[^.]+$/, "");

const a = await App.start([STEP]);
const tabs = n => a.wait(`document.readyState === "complete" && document.querySelectorAll("#doc-tabs .dt").length === ${n}`, 40000);
await tabs(1); await sleep(2000);
await a.js(`window.__mcDesktopOpen(${JSON.stringify([PART])})`);
await tabs(2);
await sleep(2500);
const pg = page(a);

const dialog = () => { try { return x("xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null").split("\n").filter(n => n && !/MöbiusCAD|openbox|^$/i.test(n))[0] ?? ""; } catch { return ""; } };
const comps = () => a.js(`return [...document.querySelectorAll("#asm-tree .ft-row .ft-name")].map(e => e.textContent).filter(s => /<\\d+>/.test(s))`);
const grown = async n => { for (let i = 0; i < 80; i++) { const c = await comps(); if (c.length >= n) { await sleep(1200); return c; } await sleep(250); } return comps(); };
const newAsm = async () => { await a.js(`document.querySelector("#new-asm").click()`); await sleep(2000); };
const rows = () => a.js(`return [...document.querySelectorAll("#asm-menu button")].map(b => b.textContent)`);
const openInsert = async () => { await pg.click('#asm-tools [data-ac="insert"]'); await sleep(700); return rows(); };
const pick = async re => {
  const i = (await rows()).findIndex(t => re.test(t));
  if (i < 0) { await pg.press("Escape"); return false; }
  await pg.click(`#asm-menu button[data-i="${await a.js(`return document.querySelectorAll("#asm-menu button")[${i}].dataset.i`)}"]`);
  return true;
};
/** Browse…, the path pasted into the system's dialog, Enter; false when no dialog came. */
async function fromFile(path, name) {
  if ((await openInsert()).length) await pick(/^\W*(Browse|Обзор)/);
  for (let i = 0; i < 40 && !dialog(); i++) await sleep(250);
  if (name) shot(name);
  if (!dialog()) return false;
  execSync("xclip -selection clipboard", { input: path, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, DISPLAY: ":99" } });
  await sleep(600);
  key("ctrl+a"); key("ctrl+v"); await sleep(500); key("Return"); await sleep(900);
  return !dialog();
}

await newAsm();
const list = await openInsert();
shot("I20-insert-menu");
row("I20", list.some(t => t.includes(stem(STEP))) && list.some(t => t.includes(stem(PART))), `open documents offered: ${list.join(" | ")}`);
await pg.press("Escape");

let ok = await fromFile(PART, "I21-insert-dialog"), c = await grown(1);
row("I21", ok && c.length === 1, `a part from a file: ${c}`);
ok = await fromFile(STEP); c = await grown(2);
row("I22", ok && c.length === 2, `a STEP model from a file: ${c}`);
await openInsert(); ok = await pick(new RegExp(stem(PART))); c = await grown(3);
row("I23", ok && c.length === 3, `an open part: ${c}`);
await openInsert(); ok = await pick(new RegExp(stem(STEP))); c = await grown(4);
row("I24", ok && c.length === 4, `an open STEP model: ${c}`);
const bodies = await a.js(`return document.querySelector("#st-stats")?.textContent`);
shot("I24-inserted");
await newAsm();
await openInsert(); ok = await pick(/mcadasm/); c = await grown(1);
row("I25", ok && c.length >= 1, `an open assembly: ${c.slice(0, 2)} (${bodies})`);
await pg.press("Escape");
const errs = await a.js(`return [...document.querySelectorAll(".toast.error, .toast.err")].map(t => t.textContent)`);
row("I26", !errs.length, `no error messages ${errs}`);
await a.quit();
report("insert.md", "Insert component in the installed app");
