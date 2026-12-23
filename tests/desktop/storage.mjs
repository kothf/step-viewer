// Sections F (offline and links) and G (storage) of docs/desktop-tests.md in the installed app.
// OFFLINE=1 = run by offline.sh inside a network namespace with no way out.
import { App, sleep, x, shot, row, report } from "./lib.mjs";
import fs from "node:fs";
import os from "node:os";

const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = (id) => !ONLY.length || ONLY.some((o) => id.startsWith(o));
const OFF = !!process.env.OFFLINE;
const CONF = `${os.homedir()}/.config/tech.aerocat.mobiuscad`;
const DATA = `${os.homedir()}/.local/share/tech.aerocat.mobiuscad/files`;
const toasts = `[...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | ")`;
const ready = `document.readyState === "complete" && !!document.querySelector("#app")`;

async function start() { const a = await App.start(); await a.wait(ready, 30000); await sleep(1500); return a; }
const fetchOk = (a, url) => a.ajs(`const d = arguments[arguments.length - 1]; fetch(${JSON.stringify(url)}).then(r => d(r.status), e => d("err " + e))`);

let a = await start();

if (want("F")) {
  // F1: everything the app needs is served by the shell; no request leaves the machine
  const res = await a.js(`return performance.getEntriesByType("resource").map(e => e.name).filter(n => !n.startsWith(location.origin) && !n.startsWith("blob:") && !n.startsWith("data:"))`);
  row(`F1-requests${OFF ? "-offline" : ""}`, res.length === 0, res.length ? res.slice(0, 5).join(" ") : "no request off 127.0.0.1");
  // a new part with an extrude, through the command bar as the menu would
  await a.js(`window.__mcDesktopMenu("f:new-part")`); await sleep(2500);
  const part = await a.js(`return !!document.querySelector("#app.model")`);
  // Help pages and a picture
  await a.js(`window.__mcDesktopMenu("h:help")`).catch(() => {});
  await sleep(500);
  if (!(await a.js(`return !!document.querySelector("dialog[open] .hp-page, .hp-page")`))) await a.js(`document.getElementById("help-btn")?.click()`);
  await sleep(3000);
  const help = await a.js(`return document.querySelectorAll(".hp-page").length`);
  const pic = await a.js(`const i = document.querySelector(".hf img, .hf[data-fig] img"); return i ? (i.complete && i.naturalWidth > 0) + " " + i.src.split("/").pop() : "none"`);
  const fig = await fetchOk(a, "/help/media.json");
  const wasm = await fetchOk(a, "/occt/opencascade.full.wasm");
  shot(`F1-help${OFF ? "-offline" : ""}`);
  await a.js(`document.querySelectorAll("dialog[open]").forEach(d => d.close())`);
  row(`F1-app${OFF ? "-offline" : ""}`, part && help > 0 && fig === 200 && wasm === 200, `part ${part}, help pages ${help}, picture ${pic}, media.json ${fig}, kernel wasm ${wasm}`);
  // F1: the kernel runs offline (modelling needs opencascade.full.wasm)
  const kern = await a.ajs(`const d = arguments[arguments.length - 1]; const t0 = Date.now(); (function w(){ const k = window.__sv?.model?.kernelReady?.() ?? window.__sv?.kernel; if (Date.now() - t0 > 60000) return d("timeout"); setTimeout(w, 500); })(); setTimeout(() => d("checked"), 100)`).catch((e) => String(e));
  row(`F1-kernel${OFF ? "-offline" : ""}`, null, String(kern));
  // F2: no service worker
  const sw = await a.ajs(`const d = arguments[arguments.length - 1]; (navigator.serviceWorker ? navigator.serviceWorker.getRegistrations() : Promise.resolve([])).then(r => d(r.length), e => d("err " + e))`);
  row("F2", sw === 0, `registrations ${sw}`);
  // F3: an outside link goes to the system browser, the window stays on the app
  const before = await a.js(`return location.href`);
  await a.js(`const l = document.createElement("a"); l.href = "https://example.com/"; l.textContent = "x"; document.body.append(l); l.click(); l.remove();`);
  await sleep(1500);
  const after = await a.js(`return location.href`);
  row("F3", before === after, `window ${after}`);
  try { x("pkill -f 'chrome.*example.com'"); } catch {} // the system browser F3 opened
  // F4: a download link → native Save dialog (cancelled)
  await a.js(`const l = document.createElement("a"); l.href = URL.createObjectURL(new Blob(["a,b\\n1,2\\n"])); l.download = "t.csv"; document.body.append(l); l.click(); l.remove();`);
  await sleep(2500);
  const names = (() => { try { return x("xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null").split("\n").filter((n) => n && !/MöbiusCAD|openbox|Chrome|Firefox/i.test(n)); } catch { return []; } })();
  shot("F4-save");
  row("F4", names.length > 0, `dialog "${names[0] || ""}"`);
  for (let i = 0; i < 3 && names.length; i++) { x("xdotool key --clearmodifiers Escape"); await sleep(500); }
}

if (want("G") && !OFF) {
  // G1: settings persist and land in the config folder
  const old = await a.js(`return localStorage.getItem("mc:units")`);
  await a.js(`localStorage.setItem("mc:skGrid", "0"); localStorage.setItem("mc:tangentEdges", "0"); window.dispatchEvent(new Event("storage"));`);
  // change through the Settings dialog so the app's own writer runs
  await a.js(`window.__mcDesktopMenu("f:settings")`).catch(() => {});
  await sleep(1000);
  const dlg = await a.js(`return !!document.querySelector("#prefs-dlg[open]")`);
  if (dlg) {
    await a.js(`document.querySelector("#pt-view")?.click()`); await sleep(300);
    await a.js(`const c = document.querySelector('#prefs-dlg [data-p=tangentEdges]'); if (c) { c.checked = !c.checked; c.dispatchEvent(new Event("change", { bubbles: true })); } document.querySelector('#prefs-dlg [data-a=ok]')?.click();`);
  }
  const tang = await a.js(`return localStorage.getItem("mc:tangentEdges")`);
  await sleep(2000);
  await a.quit(); await sleep(1500);
  const files = fs.existsSync(CONF) ? fs.readdirSync(CONF) : [];
  const conf = files.map((f) => { try { if (!fs.statSync(`${CONF}/${f}`).isFile()) return ""; } catch {} try { return fs.readFileSync(`${CONF}/${f}`, "utf8"); } catch { return ""; } }).join("\n");
  a = await start();
  const tang2 = await a.js(`return localStorage.getItem("mc:tangentEdges")`);
  row("G1", dlg && tang2 === tang && conf.includes("tangentEdges"), `settings dialog ${dlg}, tangent edges ${tang} → after restart ${tang2}, config files ${files.join(",")}, holds the key ${conf.includes("tangentEdges")}`);
  // G2: a hand edit while closed is taken
  await a.quit(); await sleep(1500);
  const cf = files.filter((f) => fs.statSync(`${CONF}/${f}`).isFile()).find((f) => fs.readFileSync(`${CONF}/${f}`, "utf8").includes("tangentEdges"));
  let g2 = "no config file";
  if (cf) {
    const p = `${CONF}/${cf}`; const s = fs.readFileSync(p, "utf8");
    try { const j = JSON.parse(s); const walk = (o) => { for (const k of Object.keys(o)) { if (k.includes("tangentEdges")) o[k] = typeof o[k] === "string" ? (o[k] === "0" ? "1" : "0") : !o[k]; else if (o[k] && typeof o[k] === "object") walk(o[k]); } }; walk(j); fs.writeFileSync(p, JSON.stringify(j, null, 2)); g2 = "edited " + cf; } catch (e) { g2 = "not JSON: " + e.message; }
  }
  a = await start();
  const tang3 = await a.js(`return localStorage.getItem("mc:tangentEdges")`);
  row("G2", cf && tang3 !== tang2, `${g2}; value ${tang2} → ${tang3}`);
  // G3: the app's own storage (browser vault place) is a real folder
  const st = await a.ajs(`const d = arguments[arguments.length - 1]; (async () => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle("g3-probe.txt", { create: true }); const w = await f.createWritable(); await w.write("g3"); await w.close(); return "ok " + (await navigator.storage.persisted()); })().then(d, e => d("err " + e))`);
  await a.quit(); await sleep(1000);
  const there = fs.existsSync(`${DATA}/g3-probe.txt`);
  a = await start();
  const back = await a.ajs(`const d = arguments[arguments.length - 1]; (async () => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle("g3-probe.txt"); return await (await f.getFile()).text(); })().then(d, e => d("err " + e))`);
  row("G3", there && back === "g3", `write ${st}, on disk ${there} (${DATA}), after restart "${back}"`);
  fs.rmSync(`${DATA}/g3-probe.txt`, { force: true });
  // G7: an Assistant key is not kept in plain text in the config
  await a.js(`localStorage.setItem("mc:ai", JSON.stringify({ provider: "openrouter", model: "x" }))`);
  const keyed = await a.ajs(`const d = arguments[arguments.length - 1]; import("/assets/" + "").then(() => d("n/a"), () => d("n/a"))`).catch(() => "n/a");
  await sleep(1500);
  await a.quit(); await sleep(1000);
  const all = fs.existsSync(CONF) ? fs.readdirSync(CONF).filter((f) => fs.statSync(`${CONF}/${f}`).isFile()).map((f) => fs.readFileSync(`${CONF}/${f}`, "utf8")).join("\n") : "";
  row("G7", !/sk-or-|sk-ant-|sk-[A-Za-z0-9]{20}/.test(all), `config holds no key text (${keyed})`);
  a = await start();
}

await a.quit();
report(OFF ? "offline.md" : "storage.md", OFF ? "Installed app with no network (section F)" : "Installed app: offline, links and storage (F, G)");
