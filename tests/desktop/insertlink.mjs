// An inserted part follows its own file in the installed app while that file is not open (rows IL-1 to IL-7).
// FX = a folder made by tests/fixtures/desktop-insert.ts. Run under tests/desktop/rig.sh.
import fs from "node:fs";
import { execSync } from "node:child_process";
import { App, sleep, page, pointer, shot, row, report, key, x } from "./lib.mjs";
const FX = process.env.FX || "/tmp/dt/fx", W = "/tmp/dt/link";
const PLATE = 60 * 60 * 20, vol = h => PLATE + 400 * h;
fs.rmSync(W, { recursive: true, force: true });
const put = (from, to) => { fs.mkdirSync(to.slice(0, to.lastIndexOf("/")), { recursive: true }); fs.copyFileSync(`${FX}/${from}`, to); };
const setup = (dir, pin) => { put("Plate.mcadprt", `${W}/${dir}/Plate.mcadprt`); put("Pin40.mcadprt", pin); };
let a, pg;
async function start() {
  a = await App.start([]); pg = page(a); await sleep(2000);
  await a.js(`location.href = location.origin + "/?debug"`); await sleep(3000);
  await a.wait(`!!window.__mcDesktopOpen && !!window.__sv`);
}
const open = async p => { await a.js(`window.__mcDesktopOpen(arguments[0])`, [p]); await a.wait(`document.querySelector("#doc-tabs .dt.on .dt-l")?.textContent.includes(${JSON.stringify(p.split("/").pop())})`); await sleep(2000); await pg.idle(); };
const volume = () => a.js(`return Math.round(window.__sv.model.last()?.props?.volume ?? 0)`);
const becomes = async (v, ms = 20000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(400)) if (await volume() === v) return v; return volume(); };
const dialog = () => { try { return x("xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null").split("\n").filter(n => n && !/MöbiusCAD|openbox|elsewhere|^$/i.test(n))[0] ?? ""; } catch { return ""; } };
/** Insert part with the file `path` picked in the system's dialog, or from the open document `tab`; then OK and Ctrl+S. */
async function insert({ path, tab }) {
  await pg.click('#mc-tools [data-c="import"]'); await sleep(900);
  if (tab) await pg.click(`#mc-menu button[data-doc="${tab}"]`);
  else {
    const i = await a.js(`const b = [...document.querySelectorAll("#mc-menu button")].findIndex(b => /Browse/.test(b.textContent)); return b`);
    if (i >= 0) await pg.click(`#mc-menu button:nth-of-type(${i + 1})`);
    for (let k = 0; k < 40 && !dialog(); k++) await sleep(250);
    execSync("xclip -selection clipboard", { input: path, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, DISPLAY: ":99" } });
    await sleep(600); key("ctrl+a"); key("ctrl+v"); await sleep(500); key("Return");
  }
  await pg.waitForSelector('#mc-pm [data-ip="break"]', { timeout: 30000 }); await pg.idle();
  await pg.click("#mc-ok"); await pg.idle();
  await save();
}
const save = async () => { key("ctrl+s"); await sleep(2500); };
/** Another program's window comes to the front and goes: what a person does between two edits. */
const away = async () => {
  const p = execSync("xmessage -name elsewhere -title elsewhere hi >/dev/null 2>&1 & echo $!", { env: { ...process.env, DISPLAY: ":99" }, shell: "/bin/bash" }).toString().trim();
  await sleep(1500); process.kill(+p); await sleep(300);
  x("wmctrl -a MöbiusCAD || true"); await sleep(300);
};
const closeTab = async name => { const p = await a.js(`const e = [...document.querySelectorAll("#doc-tabs .dt")].find(d => d.querySelector(".dt-l").textContent.includes(arguments[0])).querySelector(".dt-x, [data-dtx]").getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]`, name); await pointer(a, ...p); await sleep(1500); };
const ONLY = process.env.ONLY?.split(",");
const test = async (id, what, fn) => {
  if (ONLY && !ONLY.includes(id)) return;
  try { await start(); const [got, want] = await fn(); shot(id); row(id, got === want, `${what}: volume ${got}, expected ${want}`); }
  catch (e) { try { shot(`${id}-error`); } catch {} row(id, false, `${what}: ${e.message}`); }
  await a?.quit(); await sleep(1500);
};
const again = async () => { await a.quit(); await sleep(1500); await start(); };

await test("IL-1", "same folder, file changed while the app is open, back to its window", async () => {
  const pin = `${W}/1/Pin.mcadprt`; setup("1", pin); await open(`${W}/1/Plate.mcadprt`); await insert({ path: pin });
  if (await volume() !== vol(40)) return [await volume(), vol(40)];
  put("Pin60.mcadprt", pin); await away(); return [await becomes(vol(60)), vol(60)];
});
await test("IL-2", "same folder, file changed while the app is closed", async () => {
  const pin = `${W}/2/Pin.mcadprt`; setup("2", pin); await open(`${W}/2/Plate.mcadprt`); await insert({ path: pin });
  await again(); put("Pin60.mcadprt", pin); await open(`${W}/2/Plate.mcadprt`); return [await becomes(vol(60)), vol(60)];
});
await test("IL-3", "another folder, picked in the dialog, app closed in between", async () => {
  const pin = `${W}/lib3/Pin.mcadprt`; setup("3", pin); await open(`${W}/3/Plate.mcadprt`); await insert({ path: pin });
  await again(); put("Pin60.mcadprt", pin); await open(`${W}/3/Plate.mcadprt`); return [await becomes(vol(60)), vol(60)];
});
await test("IL-4", "another folder, inserted from its open tab, tab closed", async () => {
  const pin = `${W}/lib4/Pin.mcadprt`; setup("4", pin); await open(pin); await open(`${W}/4/Plate.mcadprt`); await insert({ tab: "Pin.mcadprt" });
  await closeTab("Pin"); put("Pin60.mcadprt", pin); await away(); return [await becomes(vol(60)), vol(60)];
});
await test("IL-5", "the same, app closed in between", async () => {
  const pin = `${W}/lib5/Pin.mcadprt`; setup("5", pin); await open(pin); await open(`${W}/5/Plate.mcadprt`); await insert({ tab: "Pin.mcadprt" });
  await again(); put("Pin60.mcadprt", pin); await open(`${W}/5/Plate.mcadprt`); return [await becomes(vol(60)), vol(60)];
});
await test("IL-6", "a different part of the same name beside the plate, the real one in its own folder", async () => {
  const pin = `${W}/lib6/Pin.mcadprt`; setup("6", pin); put("Other.mcadprt", `${W}/6/Pin.mcadprt`); await open(`${W}/6/Plate.mcadprt`); await insert({ path: pin });
  put("Pin60.mcadprt", pin); await away(); return [await becomes(vol(60)), vol(60)];
});
await test("IL-7", "both changes in a row, saved and opened again", async () => {
  const pin = `${W}/7/Pin.mcadprt`; setup("7", pin); await open(`${W}/7/Plate.mcadprt`); await insert({ path: pin });
  put("Pin60.mcadprt", pin); await away(); await becomes(vol(60)); put("Pin80.mcadprt", pin); await away(); await becomes(vol(80));
  await save(); fs.rmSync(pin); await again(); await open(`${W}/7/Plate.mcadprt`); return [await becomes(vol(80)), vol(80)];
});
report("insertlink.md", "Inserted parts follow their files in the installed app");
