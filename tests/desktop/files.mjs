import { execSync } from "node:child_process";
// Section E (files) of docs/desktop-tests.md, in the installed app: native dialogs typed into with xdotool.
import { App, sleep, x, key, type, shot, row, report } from "./lib.mjs";
import fs from "node:fs";

const FX = process.env.FX || "/tmp/dt/fx";
const W = "/tmp/dt/work";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = (id) => !ONLY.length || ONLY.some((o) => id.startsWith(o));
const docName = `document.getElementById("doc-name")?.textContent || ""`;
const stats = `document.getElementById("st-stats")?.textContent || ""`;
const toasts = `[...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | ")`;

fs.rmSync(W, { recursive: true, force: true });
fs.mkdirSync(W, { recursive: true });

// a window other than the app's own (a GTK file dialog) and its name
function dialogs() {
  try { return x("xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null").split("\n").filter((n) => n && !/MöbiusCAD|openbox|Chrome|Firefox|^$/i.test(n)); } catch { return []; }
}
async function dialog(ms = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const d = dialogs(); if (d.length) return d[0]; await sleep(250); }
  return "";
}
async function gone(ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!dialogs().length) return true; await sleep(250); } return false; }
// type a full path into a GTK save or open dialog and accept it
// The path goes in through the clipboard: GTK's inline folder completion eats typed keys and xdotool cannot type Cyrillic
async function typePath(p) {
  execSync("xclip -selection clipboard", { input: p, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, DISPLAY: ":99" } });
  await sleep(600);
  key("ctrl+a"); key("ctrl+v"); await sleep(500); key("Return"); await sleep(900);
}
async function shown(a, part, ms = 40000) {
  try { await a.wait(`(${docName}).includes(${JSON.stringify(part)}) && ((${stats}).length > 0 || !!document.querySelector("#app.asm #asm-tree .ft-row, #app.drawing .drw-view"))`, ms); return true; } catch { return false; }
}
async function openPath(a, p, part, ms) {
  await a.js(`window.__mcDesktopOpen(${JSON.stringify([p])})`);
  return shown(a, part, ms);
}
const mtime = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };

const a = await App.start();
await a.wait(`document.readyState === "complete" && !!document.querySelector("#app")`, 30000);
await sleep(1500);

if (want("E1")) {
  await a.js(`window.__mcDesktopMenu("f:open")`);
  const d = await dialog();
  shot("E1-open-dialog");
  row("E1", !!d, `dialog "${d}" (filters in the screenshot E1-open-dialog)`);
  key("Escape"); await gone();
}

if (want("E2")) {
  fs.copyFileSync(`${FX}/cube.stp`, `${W}/cube.stp`);
  x(`cd ${W} && zip -qj board.zip /home/user/step-viewer/tests/fixtures/pcb/*`);
  fs.writeFileSync(`${W}/tri.obj`, "v 0 0 0\nv 10 0 0\nv 0 10 0\nv 0 0 10\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\n");
  const files = [
    ["cube.stp", "cube"], ["cube.igs", "cube"], ["as1.brep", "as1"], ["cube.stl", "cube"], ["tri.obj", "tri"],
    ["board.zip", "board"], ["plate.mcadprt", "plate"], ["two-blocks.mcadasm", "two-blocks"], ["Plate.mcaddrw", "Plate"],
  ];
  for (const [f, part] of files) {
    const p = fs.existsSync(`${W}/${f}`) ? `${W}/${f}` : `${FX}/${f}`;
    const t0 = Date.now();
    const ok = await openPath(a, p, part, 60000);
    row(`E2-${f}`, ok, `${Date.now() - t0} ms, doc "${await a.js(`return ${docName}`)}", ${await a.js(`return ${stats}`)} ${ok ? "" : "toasts: " + (await a.js(`return ${toasts}`))}`);
    shot(`E2-${f.replace(/\W/g, "_")}`);
    await a.js(`window.__mcDesktopMenu("f:close")`); await sleep(1500);
    if (dialogs().length) key("Escape");
    const dlg = await a.js(`return [...document.querySelectorAll("dialog[open]")].map(d => d.id).join(",")`);
    if (dlg) { await a.js(`for (const d of document.querySelectorAll("dialog[open]")) { const b = [...d.querySelectorAll("button")].find(b => /don.t save|discard|close without|не сохран/i.test(b.textContent)); if (b) b.click(); else d.close(); }`); await sleep(800); }
  }
}

if (want("E3")) {
  const info = await a.js(`return fetch("/native/info", { headers: { "X-MC-Native": "1" } }).then(r => r.json())`).catch((e) => ({ err: String(e) }));
  const inf = await a.ajs(`const done = arguments[arguments.length - 1]; fetch("/native/info", { headers: { "X-MC-Native": "1" } }).then(r => r.json()).then(done, e => done({ err: String(e) }))`);
  row("E3", !!inf?.import, `/native/info ${JSON.stringify(inf)} ${info?.err || ""}`);
}

// E5: Ctrl+S on an opened part writes back in place, no dialog, no .mc-saving left
if (want("E5")) {
  fs.copyFileSync(`${FX}/plate.mcadprt`, `${W}/plate.mcadprt`);
  await openPath(a, `${W}/plate.mcadprt`, "plate");
  const m0 = mtime(`${W}/plate.mcadprt`);
  await sleep(1200);
  await a.js(`window.__mcDesktopMenu("f:save")`);
  const d = await dialog(3000);
  if (d) { key("Escape"); await gone(); }
  await sleep(1500);
  const m1 = mtime(`${W}/plate.mcadprt`);
  const left = fs.readdirSync(W).filter((f) => f.includes("mc-saving"));
  row("E5", !d && m1 > m0 && !left.length, `dialog "${d}", written ${m1 > m0}, leftovers ${left.join(",")}, toasts "${await a.js(`return ${toasts}`)}"`);
}

// E6: Save as → new file, title follows, a later save writes there
if (want("E6")) {
  await a.js(`window.__mcDesktopMenu("f:save-as")`);
  const d = await dialog();
  shot("E6-save-as");
  if (d) await typePath(`${W}/plate copy.mcadprt`);
  await gone();
  await sleep(1500);
  const ok = fs.existsSync(`${W}/plate copy.mcadprt`);
  const nm = await a.js(`return ${docName}`);
  const m0 = mtime(`${W}/plate copy.mcadprt`);
  await sleep(1100);
  await a.js(`window.__mcDesktopMenu("f:save")`); await sleep(2000);
  const again = dialogs().length; if (again) { key("Escape"); await gone(); }
  row("E6", !!d && ok && /copy/.test(nm) && mtime(`${W}/plate copy.mcadprt`) > m0 && !again, `dialog "${d}", file ${ok}, title "${nm}", second save in place ${mtime(`${W}/plate copy.mcadprt`) > m0}, asked again ${!!again}`);
}

// E9: Save as onto an existing file → GTK asks to replace
if (want("E9")) {
  await a.js(`window.__mcDesktopMenu("f:save-as")`);
  const d = await dialog();
  if (d) { await sleep(600); key("ctrl+a"); type(`${W}/plate.mcadprt`); await sleep(400); key("Return"); await sleep(1500); }
  shot("E9-replace");
  const txt = x(`xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null || true`);
  const m9 = mtime(`${W}/plate.mcadprt`);
  const asked = dialogs().length > 0; // the GTK dialog stays up with its "Replace?" question
  // cancel whatever is up
  for (let i = 0; i < 3 && dialogs().length; i++) { key("Escape"); await sleep(500); }
  row("E9", asked && mtime(`${W}/plate.mcadprt`) === m9, `asked ${asked}, file kept after cancel; after typing an existing name: windows "${txt.replace(/\n/g, " / ")}" (see E9-replace)`);
}

// E7: a folder with no write permission (read-only mount) → error toast naming the problem
if (want("E7")) {
  fs.mkdirSync("/tmp/dt/ro", { recursive: true });
  try { x("mountpoint -q /tmp/dt/ro || mount -t tmpfs -o size=1m tmpfs /tmp/dt/ro"); x("mount -o remount,ro /tmp/dt/ro"); } catch (e) { console.log(e.message); }
  await a.js(`document.querySelectorAll(".toast").forEach(t => t.remove())`);
  await a.js(`window.__mcDesktopMenu("f:save-as")`);
  const d = await dialog();
  if (d) await typePath(`/tmp/dt/ro/plate.mcadprt`);
  await sleep(2500);
  for (let i = 0; i < 3 && dialogs().length; i++) { key("Escape"); await sleep(500); }
  const t = await a.js(`return ${toasts}`);
  shot("E7-readonly");
  row("E7", t.length > 0 && !fs.existsSync("/tmp/dt/ro/plate.mcadprt"), `toasts "${t}", doc "${await a.js(`return ${docName}`)}"`);
}

// E8: a full disk → error toast, the old file unchanged
if (want("E8")) {
  fs.mkdirSync("/tmp/dt/full", { recursive: true });
  try { x("mountpoint -q /tmp/dt/full || mount -t tmpfs -o size=64k tmpfs /tmp/dt/full"); } catch (e) { console.log(e.message); }
  fs.copyFileSync(`${FX}/plate.mcadprt`, `/tmp/dt/full/plate.mcadprt`);
  const before = fs.readFileSync(`/tmp/dt/full/plate.mcadprt`);
  try { x("dd if=/dev/zero of=/tmp/dt/full/filler bs=1k count=200 2>/dev/null || true"); } catch { /* full */ }
  await openPath(a, `/tmp/dt/full/plate.mcadprt`, "plate");
  await a.js(`document.querySelectorAll(".toast").forEach(t => t.remove())`);
  await sleep(1100);
  await a.js(`window.__mcDesktopMenu("f:save")`); await sleep(3000);
  for (let i = 0; i < 3 && dialogs().length; i++) { key("Escape"); await sleep(500); }
  const t = await a.js(`return ${toasts}`);
  const same = Buffer.compare(before, fs.readFileSync(`/tmp/dt/full/plate.mcadprt`)) === 0;
  const left = fs.readdirSync("/tmp/dt/full").filter((f) => f.includes("mc-saving"));
  shot("E8-full");
  row("E8", t.length > 0 && same && !left.length, `toasts "${t}", old file unchanged ${same}, leftovers ${left.join(",")}`);
  fs.rmSync("/tmp/dt/full/filler", { force: true });
}

// E14: exports go through a native save dialog
if (want("E14")) {
  if (!fs.existsSync(`${W}/plate.mcadprt`)) fs.copyFileSync(`${FX}/plate.mcadprt`, `${W}/plate.mcadprt`);
  await openPath(a, `${W}/plate.mcadprt`, "plate");
  for (const fmt of ["step", "stl", "3mf", "png"]) {
    await a.js(`window.__mcDesktopMenu("f:export")`); await sleep(800);
    const has = await a.js(`const d = document.getElementById("export-dlg"); if (!d?.open) return false; const r = d.querySelector('input[name=xf][value=${JSON.stringify(fmt)}]'); if (!r) return "no " + ${JSON.stringify(fmt)}; r.click(); d.querySelector("[data-a=ok]").click(); return true;`);
    const d = has === true ? await dialog(60000) : "";
    if (!d) shot(`E14-${fmt}-nodialog`);
    const out = `${W}/plate-export.${fmt}`;
    if (d) await typePath(out);
    const t0 = Date.now(); while (!fs.existsSync(out) && Date.now() - t0 < 20000) await sleep(300);
    await sleep(500);
    row(`E14-${fmt}`, !!d && fs.existsSync(out) && fs.statSync(out).size > 0, `export dialog ${has}, save dialog "${d}", file ${fs.existsSync(out) ? fs.statSync(out).size + " bytes" : "missing"}, toasts "${await a.js(`return ${toasts}`)}"`);
    for (let i = 0; i < 3 && dialogs().length; i++) { key("Escape"); await sleep(500); }
    await a.js(`document.getElementById("export-dlg")?.close?.()`);
  }
}

// E20: Cyrillic folder and file names open and save
if (want("E20")) {
  const dir = `${W}/Модели и детали`;
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(`${FX}/plate.mcadprt`, `${dir}/плита.mcadprt`);
  const ok = await openPath(a, `${dir}/плита.mcadprt`, "плита");
  await a.js(`window.__mcDesktopMenu("f:save-as")`);
  const d = await dialog();
  if (d) await typePath(`${dir}/плита 2.mcadprt`);
  await sleep(2000);
  for (let i = 0; i < 3 && dialogs().length; i++) { key("Escape"); await sleep(500); }
  const saved = fs.existsSync(`${dir}/плита 2.mcadprt`);
  row("E20", ok && saved, `opened ${ok}, saved ${saved}, doc "${await a.js(`return ${docName}`)}"`);
}

await a.quit();
report("files.md", "Installed app: files (section E)");
