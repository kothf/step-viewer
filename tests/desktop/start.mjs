// Section B (start-up) and C (window) of docs/desktop-tests.md, in the installed app.
import { App, sleep, x, key, shot, win, row, report } from "./lib.mjs";
import { execSync, spawn } from "node:child_process";
import fs from "node:fs";

const FX = process.env.FX || "/tmp/dt/fx";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = (id) => !ONLY.length || ONLY.some((o) => id.startsWith(o));

const docName = `document.getElementById("doc-name")?.textContent || ""`;
const stats = `document.getElementById("st-stats")?.textContent || ""`;
const toasts = `[...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | ")`;
const errors = `(window.__dtErr || []).length`;

async function open(args = [], wait = 12000) {
  const t0 = Date.now();
  const a = await App.start(args);
  await a.wait(`document.readyState === "complete" && !!document.querySelector("#app")`, 30000);
  a.started = Date.now() - t0;
  await a.js(`window.__dtErr = []; const e0 = console.error; console.error = (...v) => { window.__dtErr.push(v.join(" ")); e0(...v); }`);
  await sleep(500);
  return a;
}
async function shown(a, part, ms = 40000) {
  try { await a.wait(`(${docName}).includes(${JSON.stringify(part)}) && (${stats}).length > 0`, ms); return true; } catch { return false; }
}

if (want("B1")) {
  const a = await open();
  const env = await a.js(`return { href: location.href, iso: crossOriginIsolated, sab: typeof SharedArrayBuffer, desk: document.documentElement.classList.contains("desktop"), cores: navigator.hardwareConcurrency, title: document.title, start: !!document.querySelector("#empty, .empty, #start") }`);
  row("B1", env.title.includes("MöbiusCAD"), `started in ${a.started} ms, title "${env.title}"`);
  row("B2", env.href.startsWith("http://127.0.0.1:4861") && env.iso && env.sab === "function" && env.desk, JSON.stringify(env));
  row("B13", a.started < 10000, `${a.started} ms to the page`);
  shot("B1-start");
  await a.quit();
}

if (want("B4")) {
  const a = await open([`${FX}/cube.stp`]);
  const ok = await shown(a, "cube");
  row("B4", ok, `doc "${await a.js(`return ${docName}`)}", stats "${await a.js(`return ${stats}`)}", title "${await a.js("return document.title")}"`);
  shot("B4-arg");
  await a.quit();
}

if (want("B5")) {
  // Relative path: tauri-driver runs the app in its own working directory, so the
  // check runs the binary from a shell in FX and hands a file over to it.
  const a = await open([`cube.stp`]);
  await sleep(4000);
  row("B5", null, `relative path from the driver's cwd: doc "${await a.js(`return ${docName}`)}", toasts "${await a.js(`return ${toasts}`)}"`);
  await a.quit();
}

if (want("B6")) {
  const a = await open([`${FX}/Модели и детали/вал 1.step`]);
  const ok = await shown(a, "вал 1");
  row("B6", ok, `doc "${await a.js(`return ${docName}`)}"`);
  shot("B6-cyrillic");
  await a.quit();
}

if (want("B7")) {
  const a = await open([`${FX}/nothing-here.step`]);
  await sleep(5000);
  const t = await a.js(`return ${toasts}`);
  row("B7", /not found|не найден|could not|cannot|не удалось/i.test(t), `toasts "${t}"`);
  shot("B7-missing");
  await a.quit();
}

if (want("B8")) {
  const a = await open([`${FX}/cube.stp`, `${FX}/as1.brep`]);
  await sleep(15000);
  const tabs = await a.js(`return [...document.querySelectorAll("#doc-tabs [data-dt]")].map(t => t.textContent.trim())`);
  row("B8", tabs.length >= 2, `tabs ${JSON.stringify(tabs)}, doc "${await a.js(`return ${docName}`)}"`);
  shot("B8-two");
  await a.quit();
}

if (want("B9")) {
  const a = await open();
  const addr = fs.readFileSync("/tmp/dt/dbus.addr", "utf8").trim();
  const p = spawn("/usr/bin/mobiuscad", [`${FX}/cube.igs`], { env: { ...process.env, DISPLAY: ":99", DBUS_SESSION_BUS_ADDRESS: addr }, stdio: "ignore" });
  const t0 = Date.now();
  let exited = null; p.on("exit", (c) => (exited = c));
  const ok = await shown(a, "cube", 30000);
  await sleep(1000);
  const wins = x(`xdotool search --name 'MöbiusCAD' 2>/dev/null | wc -l`);
  row("B9", ok && exited !== null, `second launch handed over: ${ok}, second process exited: ${exited}, windows: ${wins}, ${Date.now() - t0} ms`);
  if (exited === null) p.kill();
  await a.quit();
}

if (want("B10")) {
  const a = await open([`${FX}/note.txt`]);
  await sleep(4000);
  row("B10", null, `toasts "${await a.js(`return ${toasts}`)}", doc "${await a.js(`return ${docName}`)}"`);
  shot("B10-txt");
  await a.quit();
}

if (want("C1")) {
  const a = await open();
  const t0 = await a.js("return document.title");
  await a.js(`document.querySelector("#empty-part, [data-a=newpart], #new-part")?.click()`);
  await sleep(2500);
  const t1 = await a.js("return document.title");
  const wmTitle = x(`xdotool getwindowname $(xdotool search --name 'MöbiusCAD' | head -1)`);
  row("C1", t0 === "MöbiusCAD" && t1 !== t0, `start "${t0}", new part "${t1}", window "${wmTitle}"`);
  await a.quit();
}

if (want("C2")) {
  const a = await open();
  const w = win();
  const geo = x(`xdotool getwindowgeometry ${w}`);
  const inner = await a.js(`return [innerWidth, innerHeight, screen.width, screen.height, document.querySelector(".status, #status")?.getBoundingClientRect().bottom]`);
  row("C2-size", inner[1] <= 1000, `default window ${geo.replace(/\n/g, " ")}, page ${JSON.stringify(inner)}`);
  shot("C2-default");
  for (const [W, H] of [[1280, 720], [900, 600]]) {
    x(`wmctrl -r MöbiusCAD -b remove,maximized_vert,maximized_horz`); x(`xdotool windowsize ${w} ${W} ${H}`); await sleep(1500);
    const f = await a.js(`const st = document.querySelector(".status, #status"); const r = st?.getBoundingClientRect(); return { w: innerWidth, h: innerHeight, statusBottom: r?.bottom, sideways: document.documentElement.scrollWidth > innerWidth + 1 }`);
    row(`C2-${W}`, f.statusBottom <= f.h + 1 && !f.sideways, JSON.stringify(f));
    shot(`C2-${W}x${H}`);
  }
  await a.quit();
}

report("start.md", "Installed app: start-up and window");
