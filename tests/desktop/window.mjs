// C3 (window place kept), C5/C6/C7 (close prompts), C8 (killed with unsaved work → recovery) in the installed app.
import { App, sleep, x, row, report, win, shot } from "./lib.mjs";
import fs from "node:fs";
import os from "node:os";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = (id) => !ONLY.length || ONLY.some((o) => id.startsWith(o));
const sh = (c) => { try { return x(c + " 2>&1"); } catch (e) { return String(e.stdout ?? e.message); } };
const start = async (args = []) => { const a = await App.start(args); await a.wait(`document.readyState === "complete" && !!document.querySelector("#app")`, 30000); await sleep(2500); return a; };
const alive = () => sh("pgrep -x mobiuscad").trim().length > 0;
const geo = () => { const id = win(); const g = id ? sh(`xdotool getwindowgeometry ${id}`) : ""; return [/Position: (\d+),(\d+)/.exec(g)?.slice(1).map(Number), /Geometry: (\d+)x(\d+)/.exec(g)?.slice(1).map(Number)]; };
const closeWin = () => sh("wmctrl -c MöbiusCAD");
const waitGone = async (ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!alive()) return true; await sleep(250); } return false; };
const dirty = async (a) => { await a.js(`window.__mcDesktopMenu("f:new-part")`); await sleep(3000); await a.js(`document.querySelector('#mc-tools [data-c="plane"]')?.click()`); await sleep(1500); await a.js(`document.querySelector("#mc-ok")?.click() ?? document.querySelector("#mc-pm .pm-ok")?.click()`); await sleep(2500); return a.js(`return document.title`); };

let a;
if (want("C3")) {
  a = await start();
  const id = win(); sh(`xdotool windowsize ${id} 1200 760`); sh(`xdotool windowmove ${id} 140 100`); await sleep(1200);
  const before = geo();
  closeWin(); const ended = await waitGone(); await a.quit().catch(() => {});
  a = await start(); await sleep(1000);
  const after = geo();
  row("C3", ended && after[1]?.[0] === before[1]?.[0] && after[1]?.[1] === before[1]?.[1] && Math.abs(after[0]?.[0] - before[0]?.[0]) <= 30 && Math.abs(after[0]?.[1] - before[0]?.[1]) <= 30, `before close ${JSON.stringify(before)}, after restart ${JSON.stringify(after)}`);
  // C5: nothing changed → closes at once
  closeWin(); const c5 = await waitGone(5000); await a.quit().catch(() => {});
  row("C5", c5, `window ✕ with nothing open: process ended ${c5}`);
}
if (want("C6")) {
  a = await start();
  const title = await dirty(a);
  closeWin(); await sleep(1500);
  const asked = await a.js(`return [...document.querySelectorAll("dialog[open]")].map(d => d.id + ": " + d.innerText.replace(/\\s+/g, " ").slice(0, 120))`);
  shot("C6-prompt");
  const cancel = await a.js(`const d = document.querySelector("dialog[open]"); const b = d && [...d.querySelectorAll("button")].find(b => /cancel/i.test(b.textContent)); b?.click(); return !!b`);
  await sleep(1000);
  const still = alive();
  closeWin(); await sleep(1500);
  const discard = await a.js(`const d = document.querySelector("dialog[open]"); const b = d && [...d.querySelectorAll("button")].find(b => /don.t save|discard|close/i.test(b.textContent) && !/cancel/i.test(b.textContent)); b?.click(); return b?.textContent ?? null`).catch(() => "gone");
  const ended = await waitGone(); await a.quit().catch(() => {});
  row("C6", asked.length > 0 && cancel && still && ended, `unsaved "${title}": prompt ${JSON.stringify(asked)}; Cancel keeps the window ${still}; "${discard}" closes ${ended}`);
}
if (want("C7")) {
  a = await start();
  await dirty(a);
  await a.js(`window.__mcDesktopMenu("f:exit")`); await sleep(1500);
  const asked = await a.js(`return document.querySelectorAll("dialog[open]").length`);
  await a.js(`const d = document.querySelector("dialog[open]"); const b = d && [...d.querySelectorAll("button")].find(b => /don.t save|discard|close|exit/i.test(b.textContent) && !/cancel/i.test(b.textContent)); b?.click();`).catch(() => {});
  const ended = await waitGone(); await a.quit().catch(() => {});
  row("C7", asked > 0 && ended, `File ▸ Exit with an unsaved part: prompt ${asked > 0}, then ended ${ended}`);
}
if (want("C8")) {
  a = await start();
  await a.js(`Object.keys(localStorage).filter(k => k.startsWith("mcad:journal")).forEach(k => localStorage.removeItem(k))`);
  const title = await dirty(a);
  await sleep(4000); // the autosave journal writes after a short delay
  sh("pkill -9 -x mobiuscad"); await sleep(1500); await a.quit().catch(() => {});
  a = await start(); await sleep(3000);
  const offer = await a.js(`const b = document.querySelector("#mc-recover"); return b && !b.hidden ? b.innerText.replace(/\\s+/g, " ") : ""`);
  const name = title.replace(/ · .*/, "").replace(/\s*•$/, "");
  let back = "";
  if (offer.includes(name)) { await a.js(`document.querySelector("#mc-recover [data-rec]").click()`); await sleep(4000); back = await a.js(`return document.title + " / " + (window.__sv ? "" : "") + document.querySelectorAll("#mc-tree .ft-row").length + " tree rows"`); }
  shot("C8-recovered");
  row("C8", offer.includes(`Recover ${name}`) && /Part/.test(back), `killed with unsaved "${title}"; start screen: "${offer.slice(0, 120)}"; after Recover: ${back}`);
  await a.quit();
}
report("window.md", "Installed app: window and closing (C3, C5–C8)");
