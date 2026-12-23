// A7 (upgrade over the previous release) and A8 (remove keeps user data, reinstall brings it back).
// OLD = previous .deb, NEW = this build's .deb.
import { App, sleep, x, row, report, win } from "./lib.mjs";
import fs from "node:fs";
import os from "node:os";
const OLD = process.env.OLD || "/tmp/dt/old/old.deb", NEW = process.env.NEW;
const DATA = `${os.homedir()}/.local/share/tech.aerocat.mobiuscad/files`;
const sh = (c) => { try { return x(c + " 2>&1"); } catch (e) { return String(e.stdout ?? e.message); } };
const start = async () => { const a = await App.start(); await a.wait(`document.readyState === "complete" && !!document.querySelector("#app")`, 30000); await sleep(2500); return a; };
const recent = (a) => a.ajs(`const d = arguments[arguments.length - 1]; const r = indexedDB.open("mc-recent"); r.onsuccess = () => { const db = r.result; try { const q = db.transaction(db.objectStoreNames[0]).objectStore(db.objectStoreNames[0]).getAll(); q.onsuccess = () => d(q.result.map(e => e.name ?? e.names?.join("+") ?? "?")); q.onerror = () => d([]); } catch (e) { d(["err " + e]); } }; r.onerror = () => d([]);`);

sh(`dpkg -i ${OLD}`);
const v0 = sh("dpkg-query -W -f '${Version}' mobiuscad");
let a = await start();
await a.js(`window.__mcDesktopOpen(["/tmp/dt/fx/plate.mcadprt"])`); await sleep(6000);
await a.js(`localStorage.setItem("mc:tangentEdges", "0"); localStorage.setItem("mc:a7", "kept")`);
await a.ajs(`const d = arguments[arguments.length - 1]; (async () => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle("a7-probe.txt", { create: true }); const w = await f.createWritable(); await w.write("a7"); await w.close(); })().then(() => d(1), e => d(String(e)))`);
const w = win(); if (w) { sh(`xdotool windowsize ${w} 1200 760`); sh(`xdotool windowmove ${w} 120 90`); }
await sleep(1500);
const r0 = await recent(a);
await a.quit(); await sleep(2000);

sh(`dpkg -i ${NEW}`);
const v1 = sh("dpkg-query -W -f '${Version}' mobiuscad");
a = await start();
const s1 = await a.js(`return [localStorage.getItem("mc:tangentEdges"), localStorage.getItem("mc:a7")]`);
const r1 = await recent(a);
const geo = (() => { const id = win(); return id ? sh(`xdotool getwindowgeometry ${id}`).replace(/\s+/g, " ") : ""; })();
row("A7", v0 !== v1 && s1[1] === "kept" && s1[0] === "0" && r1.length >= r0.length && r1.length > 0 && fs.existsSync(`${DATA}/a7-probe.txt`),
  `${v0} → ${v1}: settings ${JSON.stringify(s1)}, recent ${r0.length} → ${r1.length} (${r1.slice(0, 3).join(", ")}), app storage file kept ${fs.existsSync(`${DATA}/a7-probe.txt`)}, window ${geo}`);
await a.quit(); await sleep(1500);

sh("dpkg -r mobiuscad");
const gone = ["/usr/bin/mobiuscad", "/usr/share/applications/mobiuscad.desktop", "/usr/share/mime/packages/mobiuscad.xml", "/usr/lib/mobiuscad/mobiuscad-import", "/usr/share/icons/hicolor/48x48/mimetypes/application-x-mobiuscad-part.png"].filter((f) => fs.existsSync(f));
const kept = fs.existsSync(`${os.homedir()}/.config/tech.aerocat.mobiuscad`) && fs.existsSync(`${DATA}/a7-probe.txt`);
const mime = sh("xdg-mime query filetype /tmp/dt/fx/plate.mcadprt");
sh(`dpkg -i ${NEW}`);
a = await start();
const s2 = await a.js(`return localStorage.getItem("mc:a7")`);
row("A8", gone.length === 0 && kept && s2 === "kept", `removed: left behind ${gone.join(", ") || "nothing"}; user data kept ${kept}; .mcadprt type after removal "${mime}"; after reinstall settings "${s2}"`);
await a.quit();
fs.rmSync(`${DATA}/a7-probe.txt`, { force: true });
report("upgrade.md", "Installed app: upgrade and reinstall (A7, A8)");
