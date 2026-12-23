// Rows E10–E13, E15–E19 of docs/desktop-tests.md in the installed app (the rest of section E).
import { execSync, spawn } from "node:child_process";
import { App, sleep, x, key, shot, row, report } from "./lib.mjs";
import fs from "node:fs";

const FX = process.env.FX || "/tmp/dt/fx";
const W = "/tmp/dt/more";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = (id) => !ONLY.length || ONLY.some((o) => id.startsWith(o));
const docName = `document.getElementById("doc-name")?.textContent || ""`;
const stats = `document.getElementById("st-stats")?.textContent || ""`;
const toasts = `[...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | ")`;
const sh = (c) => { try { return x(c + " 2>&1"); } catch (e) { return String(e.stdout ?? e.message); } };
fs.rmSync(W, { recursive: true, force: true });
fs.mkdirSync(W, { recursive: true });

function dialogs() {
  try { return x("xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null").split("\n").filter((n) => n && !/MöbiusCAD|openbox|Chrome|Firefox|^$/i.test(n)); } catch { return []; }
}
async function dialog(ms = 10000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const d = dialogs(); if (d.length) return d[0]; await sleep(250); } return ""; }
async function gone(ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!dialogs().length) return true; await sleep(250); } return false; }
async function paste(p) { execSync("xclip -selection clipboard", { input: p, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, DISPLAY: ":99" } }); await sleep(500); }
async function typePath(p) { await paste(p); key("ctrl+a"); key("ctrl+v"); await sleep(500); key("Return"); await sleep(900); }
// a folder chooser: the location bar takes the path, then Select
async function typeFolder(p) { await paste(p.endsWith("/") ? p : p + "/"); key("ctrl+l"); await sleep(300); key("ctrl+a"); key("ctrl+v"); await sleep(600); key("Return"); await sleep(900); if (dialogs().length) { key("Return"); await sleep(900); } }
async function shown(a, part, ms = 40000) {
  try { await a.wait(`(${docName}).includes(${JSON.stringify(part)}) && ((${stats}).length > 0 || !!document.querySelector("#app.asm #asm-tree .ft-row, #app.drawing .drw-view"))`, ms); return true; } catch { return false; }
}
const ready = `document.readyState === "complete" && !!document.querySelector("#app")`;
const start = async (args = []) => { const a = await App.start(args); await a.wait(ready, 30000); await sleep(2000); return a; };
const mtime = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
const zipList = (p) => sh(`unzip -Z1 '${p}'`).split("\n").filter(Boolean);
// one undoable change to the open part: a reference plane
const change = async (a) => { await a.js(`document.querySelector("#cm-t-features")?.click()`); await sleep(300); await a.js(`document.querySelector('#mc-tools [data-c="plane"]')?.click()`); await sleep(1500); await a.js(`(document.querySelector("#mc-ok") ?? document.querySelector("#mc-pm .pm-ok"))?.click()`); await sleep(2500); };
const feats = (a) => a.js(`return document.querySelectorAll("#mc-tree .ft-row").length`);

let a = await start();

if (want("E10")) {
  const p = `${W}/e10.mcadprt`;
  fs.copyFileSync(`${FX}/plate.mcadprt`, p);
  await a.js(`window.__mcDesktopOpen([${JSON.stringify(p)}])`);
  const ok = await shown(a, "e10");
  await change(a);
  // another program rewrites the file meanwhile (a copy of the cube STEP's part of the same name would not do: a different valid part)
  const other = Buffer.from(fs.readFileSync(`${FX}/two-blocks.mcadasm`));
  fs.writeFileSync(p, other);
  const before = fs.readFileSync(p);
  await a.js(`window.__mcDesktopMenu("f:save")`); await sleep(3000);
  const d = dialogs(), t = await a.js(`return ${toasts}`), modal = await a.js(`return [...document.querySelectorAll("dialog[open]")].map(d => d.innerText.replace(/\\s+/g, " ").slice(0, 160))`);
  shot("E10-after-save");
  const after = fs.readFileSync(p), changed = !after.equals(before), alive = sh("pgrep -x mobiuscad").length > 0;
  row("E10", ok && alive, `opened ${ok}; after the file was replaced on disk, Ctrl+S: dialogs ${JSON.stringify(d)}, in-app ${JSON.stringify(modal)}, toasts "${t}", file rewritten by the app ${changed}, app alive ${alive}`);
  for (const _ of modal) { await a.js(`document.querySelector("dialog[open] [data-a=cancel], dialog[open] button")?.click()`); await sleep(400); }
  if (d.length) { key("Escape"); await gone(); }
}

if (want("E11") || want("E12")) {
  const dir = `${W}/asm`; fs.mkdirSync(dir, { recursive: true });
  await a.js(`window.__mcDesktopOpen([${JSON.stringify(`${FX}/two-blocks.mcadasm`)}])`);
  await shown(a, "two-blocks");
  await sleep(3000);
  await a.js(`window.__mcDesktopMenu("f:save-as")`); await sleep(1500);
  // the assembly's name first (an app dialog), then the folder (a native one)
  const named = await a.js(`return !!document.querySelector("#name-dlg[open]")`);
  if (named) await a.js(`document.querySelector("#name-dlg [data-a=ok], #name-dlg button[value=ok], #name-dlg form button:last-of-type")?.click()`);
  const d = await dialog();
  shot("E11-folder-dialog");
  if (d) await typeFolder(dir);
  await gone(); await sleep(5000);
  const files = fs.readdirSync(dir), toast1 = await a.js(`return ${toasts}`);
  shot("E11-saved");
  const asmFile = files.find((f) => f.endsWith(".mcadasm")), parts = files.filter((f) => f.endsWith(".mcadprt"));
  await a.quit(); await sleep(1500);
  // open the saved assembly from the command line: its parts load from the folder with no question
  a = await start(asmFile ? [`${dir}/${asmFile}`] : []);
  const opened = asmFile ? await shown(a, asmFile.replace(/\.mcadasm$/, ""), 60000) : false;
  await sleep(5000);
  const asked = dialogs(), modal = await a.js(`return [...document.querySelectorAll("dialog[open]")].map(d => d.id)`);
  const bar = await a.js(`return document.querySelector("#asm-refs:not([hidden])")?.innerText ?? ""`);
  const nparts = await a.js(`return document.querySelectorAll("#asm-tree .ft-row").length`);
  shot("E11-reopened");
  row("E11", !!asmFile && parts.length >= 1 && opened && !asked.length && !modal.length, `name dialog ${named}, folder dialog "${d}"; written ${files.join(", ")}; toasts "${toast1}"; reopened from the command line ${opened}, tree rows ${nparts}, questions ${JSON.stringify([...asked, ...modal])}, refs bar "${bar}"`);
  if (want("E12") && parts.length) {
    // Open part from the component menu, change it, Return to assembly, Save: the part file on disk changes
    const pf = `${dir}/${parts[0]}`, m0 = mtime(pf);
    const opened2 = await a.js(`const r = document.querySelector("#asm-tree .ft-row.ft-comp"); if (!r) return false; r.click(); const b = r.getBoundingClientRect(); r.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: b.x + 20, clientY: b.y + 5 })); return true;`);
    await sleep(800);
    const item = await a.js(`const b = [...document.querySelectorAll("#asm-menu button, #mc-menu button")].find(b => b.textContent.trim() === "Open part"); b?.click(); return !!b`);
    await sleep(6000);
    const inPart = await a.js(`return !!document.querySelector("#app.model") && !!document.querySelector("#mc-ret")`);
    await change(a);
    await a.js(`document.querySelector("#mc-ret [data-a=ret]")?.click()`); await sleep(6000);
    const back = await a.js(`return !!document.querySelector("#app.asm")`);
    await a.js(`window.__mcDesktopMenu("f:save")`); await sleep(6000);
    const d2 = dialogs(); if (d2.length) { await typeFolder(dir); await gone(); await sleep(4000); }
    const m1 = mtime(pf);
    shot("E12-after");
    row("E12", opened2 && item && inPart && back && m1 > m0, `menu ${item}, in the part ${inPart}, back in the assembly ${back}, save asked ${JSON.stringify(d2)}, ${parts[0]} rewritten ${m1 > m0}`);
  }
}

if (want("E13")) {
  const p = `${W}/drw/Plate.mcaddrw`; fs.mkdirSync(`${W}/drw`, { recursive: true });
  fs.copyFileSync(`${FX}/Plate.mcaddrw`, p);
  await a.js(`window.__mcDesktopOpen([${JSON.stringify(p)}])`);
  const ok = await a.wait(`document.title.includes("Plate") && !!document.querySelector("#app.drawing .drw-view")`, 60000).then(() => true, () => false);
  await sleep(4000);
  const v0 = await a.js(`return document.querySelectorAll(".drw-view").length`);
  await a.js(`window.__mcDesktopMenu("f:save-as")`);
  const d = await dialog();
  if (d) await typePath(`${W}/drw/Plate copy.mcaddrw`);
  await gone(); await sleep(3000);
  const saved = fs.existsSync(`${W}/drw/Plate copy.mcaddrw`);
  await a.quit(); await sleep(1500);
  a = await start([`${W}/drw/Plate copy.mcaddrw`]);
  const re = await a.wait(`document.title.includes("Plate copy") && !!document.querySelector("#app.drawing .drw-view")`, 60000).then(() => true, () => false); await sleep(5000);
  const v1 = await a.js(`return document.querySelectorAll(".drw-view").length`);
  shot("E13-reopened");
  row("E13", ok && saved && re && v1 === v0 && v0 > 0, `drawing opened ${ok} with ${v0} views; Save as dialog "${d}", written ${saved}; reopened from the command line ${re} with ${v1} views`);
}

if (want("E15")) {
  await a.js(`window.__mcDesktopOpen([${JSON.stringify(`${FX}/two-blocks.mcadasm`)}])`);
  await shown(a, "two-blocks"); await sleep(3000);
  await a.js(`window.__mcDesktopMenu("f:pack")`); await sleep(1200);
  const dlg = await a.js(`return !!document.querySelector("#pack-dlg[open]")`);
  await a.js(`const d = document.querySelector("#pack-dlg"); (d?.querySelector("[data-a=ok], button.primary") ?? [...(d?.querySelectorAll("button") ?? [])].pop())?.click()`);
  const d = await dialog();
  const z = `${W}/pack.zip`;
  if (d) await typePath(z);
  await gone(); await sleep(4000);
  const list = fs.existsSync(z) ? zipList(z) : [];
  shot("E15-pack");
  row("E15", dlg && list.some((f) => f.endsWith(".mcadasm")) && list.filter((f) => f.endsWith(".mcadprt")).length >= 1, `Pack and Go window ${dlg}, save dialog "${d}", zip holds ${list.join(", ")}`);
}

// E16/E17: a GTK drag source (python3-gi) drags file URIs onto the window; xdotool moves the pointer
async function dragIn(paths, label) {
  const py = `${W}/drag.py`;
  fs.writeFileSync(py, `import gi, sys\ngi.require_version("Gtk", "3.0")\nfrom gi.repository import Gtk, Gdk\nuris = [ "file://" + p for p in sys.argv[1:] ]\nw = Gtk.Window(title="dragsrc"); w.move(0, 0); w.set_default_size(120, 120)\nb = Gtk.Button(label="drag"); w.add(b)\nb.drag_source_set(Gdk.ModifierType.BUTTON1_MASK, [], Gdk.DragAction.COPY); b.drag_source_add_uri_targets()\nb.connect("drag-data-get", lambda w, c, d, i, t: d.set_uris(uris))\nw.connect("destroy", Gtk.main_quit); w.show_all(); Gtk.main()\n`);
  const p = spawn("/usr/bin/python3.12", [py, ...paths], { env: { ...process.env, DISPLAY: ":99", GDK_BACKEND: "x11" }, stdio: "ignore" });
  await sleep(2500);
  const id = sh("xdotool search --name dragsrc | head -1").trim();
  sh(`xdotool windowmove ${id} 1450 850`); await sleep(800);
  const g = sh(`xdotool getwindowgeometry ${id}`); const m = /Position: (\d+),(\d+)/.exec(g); const [sx, sy] = m ? [+m[1] + 50, +m[2] + 50] : [1500, 900];
  sh(`xdotool mousemove ${sx} ${sy}`); await sleep(300); sh("xdotool mousedown 1"); await sleep(300);
  for (let i = 1; i <= 12; i++) { sh(`xdotool mousemove ${sx - i * 80} ${sy - i * 40}`); await sleep(120); }
  sh("xdotool mousemove 700 450"); await sleep(600); shot(`${label}-dragging`); sh("xdotool mouseup 1"); await sleep(4000);
  p.kill();
}
if (want("E16")) {
  fs.copyFileSync(`${FX}/cube.stp`, `${W}/dropped.stp`);
  await dragIn([`${W}/dropped.stp`], "E16");
  const ok = await shown(a, "dropped", 30000);
  shot("E16-dropped");
  row("E16", ok, `file dragged from a GTK drag source onto the window: "${await a.js(`return ${docName}`)}" ${await a.js(`return ${stats}`)}`);
}
if (want("E17")) {
  const dir = `${W}/dropdir`; fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(`${FX}/cube.stp`, `${dir}/a1.stp`); fs.copyFileSync(`${FX}/cube.igs`, `${dir}/a2.igs`); fs.writeFileSync(`${dir}/readme.txt`, "x");
  await dragIn([dir], "E17");
  await sleep(4000);
  const tabs = await a.js(`return [...document.querySelectorAll("#doc-tabs [data-dt]")].map(t => t.textContent.trim())`);
  shot("E17-dropped");
  row("E17", tabs.some((t) => /a1/.test(t)) && tabs.some((t) => /a2/.test(t)), `folder dragged in: tabs ${JSON.stringify(tabs)}, toasts "${await a.js(`return ${toasts}`)}"`);
}

if (want("E18")) {
  const p = `${FX}/big-many.step`, mb = (fs.statSync(p).size / 1e6).toFixed(0);
  const rss = () => +sh("ps -C WebKitWebProcess -o rss= | sort -n | tail -1").trim() / 1024;
  const t0 = Date.now(); let peak = 0;
  await a.js(`window.__mcDesktopOpen([${JSON.stringify(p)}])`);
  let ok = false;
  while (Date.now() - t0 < 600000) { peak = Math.max(peak, rss()); ok = await a.js(`return (${docName}).includes("big-many") && (${stats}).length > 0`).catch(() => false); if (ok) break; await sleep(2000); }
  const sec = ((Date.now() - t0) / 1000).toFixed(0);
  shot("E18-big");
  row("E18", ok, `${mb} MB STEP (2000 parts) opened ${ok} in ${sec} s, native reader ${await a.js(`return fetch("/native/info", { headers: { "X-MC-Native": "1" } }).then(r => r.json()).then(j => j.import)`).catch(() => "?")}, WebKit process peak ${peak.toFixed(0)} MB; ${await a.js(`return ${stats}`)}`);
}

if (want("E19")) {
  // the app's own save opened in the browser build (dist served on :8124), and the browser's save opened here
  const saved = `${W}/e19-desktop.mcadprt`;
  fs.copyFileSync(`${FX}/plate.mcadprt`, saved);
  await a.js(`window.__mcDesktopOpen([${JSON.stringify(saved)}])`); await shown(a, "e19");
  await change(a);
  await a.js(`window.__mcDesktopMenu("f:save")`); await sleep(3000);
  const n1 = await feats(a);
  fs.writeFileSync(`${W}/e19.cjs`, `const { chromium } = require("playwright");(async () => { const b = await chromium.launch(); const pg = await b.newPage(); await pg.goto("http://127.0.0.1:8124/?nokernel"); await pg.waitForTimeout(2000); await pg.setInputFiles("#file-input", process.argv[2]); await pg.waitForFunction(() => (document.getElementById("doc-name")?.textContent || "").includes("e19"), null, { timeout: 60000 }); await pg.waitForTimeout(3000); console.log(await pg.evaluate(() => document.querySelectorAll("#mc-tree .ft-row").length)); await b.close(); })().catch(e => { console.log("ERR " + e.message); process.exit(0); });`);
  const srv = spawn("python3", ["-m", "http.server", "8124", "-d", "/home/user/step-viewer/dist/step-viewer"], { stdio: "ignore" });
  await sleep(1500);
  const n2 = sh(`cd /tmp && NODE_PATH=$(npm root -g) node ${W}/e19.cjs '${saved}'`).trim().split("\n").pop();
  srv.kill();
  row("E19", String(n1) === n2, `saved here with ${n1} tree rows; the browser build (Chromium) opens it with ${n2}; plate.mcadprt (made in the browser) opened here already in E2/E10`);
}

await a.quit();
report("more.md", "Installed app: the rest of section E");
