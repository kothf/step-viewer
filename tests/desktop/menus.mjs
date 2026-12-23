// Section D (menus and keys) of docs/desktop-tests.md, in the installed app.
import { App, sleep, x, key, shot, row, report } from "./lib.mjs";

const FX = process.env.FX || "/tmp/dt/fx";
const a = await App.start([`${FX}/cube.stp`]);
await a.wait(`(document.getElementById("doc-name")?.textContent || "").includes("cube")`, 40000);
await sleep(1500);

// record what the page sends the shell from now on
await a.js(`window.__dtCalls = []`); // invoke is not writable: shell calls are seen by their windows (xdotool)

// D1: header copies of the native menus are hidden
const dup = await a.js(`return ["#file-btn", "#new-part", "#new-more", "#settings-btn", "#theme", "#lang-btn", "#help-btn"].filter(s => { const e = document.querySelector(s); return e && e.offsetParent !== null; })`);
row("D1", dup.length === 0, dup.length ? `visible: ${dup.join(", ")}` : "no header copies of File, New, Settings, theme, language, Help");

// D11 Russian: switch the language, the menu is sent again in Russian
await a.js(`document.querySelector("#lang-btn")?.click()`);
await sleep(1200);
const menuRu = { menus: await a.js(`return window.__mcMenuSent || []`) };
const labelsRu = JSON.stringify(menuRu || {});
row("D11", /Файл/.test(labelsRu) && /Правка/.test(labelsRu) && /Вид/.test(labelsRu), `menus: ${(menuRu?.menus || menuRu?.specs || []).map?.(m => m.label).join(", ") || labelsRu.slice(0, 200)}`);
const english = [];
for (const m of menuRu?.menus || []) for (const it of m.items || []) if (it.label && /^[A-Za-z][A-Za-z .…,'()]+$/.test(it.label) && !/MöbiusCAD|STEP|STL|3MF|PDF|DXF|DWG|PNG|IGES/.test(it.label)) english.push(it.label);
row("D11-en", english.length === 0, english.length ? `English in the Russian menus: ${english.join(" | ")}` : "all Russian");
await a.js(`document.querySelector("#lang-btn")?.click()`);
await sleep(1200);
const menu = { menus: await a.js(`return window.__mcMenuSent || []`) };
const items = [];
for (const m of menu?.menus || []) for (const it of m.items || []) if (it.id) items.push({ menu: m.label, ...it });
row("D2-list", items.length > 20, `${items.length} items: ${(menu?.menus || []).map(m => `${m.label} (${(m.items || []).filter(i => i.id).length})`).join(", ")}`);
console.log(JSON.stringify(menu?.menus?.map(m => [m.label, m.items.map(i => (i.id ? `${i.id}${i.on === false ? "(off)" : ""}` : "-"))]), null, 0));

// D14: every command has an icon with something drawn in it (headings, `v:-<n>`, have none)
const bare = items.filter(i => i.id && !i.id.startsWith("v:-") && !(i.icon?.length === 1024 && i.icon.some((v, k) => k % 4 === 3 && v > 100)));
row("D14", bare.length === 0, bare.length ? `no icon: ${bare.map(i => i.label).join(", ")}` : `${items.length} items, each command with an icon`);

// D2: each File item that is on opens something visible (dialog, toast, new tab) or is a known action
const visible = `(() => { const d = [...document.querySelectorAll("dialog[open]")].map(d => d.id || d.className); const t = [...document.querySelectorAll(".toast")].map(t => t.textContent.slice(0, 60)); return { d, t, title: document.title, tabs: document.querySelectorAll("#doc-tabs [data-dt]").length, calls: window.__dtCalls.filter(c => /^pick_|write_file|open_url/.test(c[0])).map(c => c[0]) }; })()`;
const skip = new Set(["f:exit", "f:open", "f:open-drawing", "f:recent-clear"]);
for (const it of items.filter(i => i.id.startsWith("f:"))) {
  if (skip.has(it.id) || it.on === false || it.id.startsWith("f:recent:")) continue;
  await a.js(`window.__dtCalls.length = 0; document.querySelectorAll(".toast").forEach(t => t.remove())`);
  await a.js(`window.__mcDesktopMenu(${JSON.stringify(it.id)})`);
  await sleep(1800);
  const v = await a.js(`return ${visible}`);
  // a native dialog (Open, Save, folder) is a window of its own
  let wins = []; try { wins = x("xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null").split("\n").filter(n => n && !/MöbiusCAD|openbox/i.test(n)); } catch { /* none */ }
  v.calls = wins;
  const did = v.d.length || v.t.length || v.calls.length || !v.title.startsWith("cube");
  row(`D2 ${it.id}`, !!did, `${it.label}: dialogs ${JSON.stringify(v.d)}, toasts ${JSON.stringify(v.t)}, shell ${JSON.stringify(v.calls)}, title "${v.title}"`);
  shot(`D2-${it.id.replace(/[^a-z0-9-]/gi, "_")}`);
  // back to the model: close dialogs with Esc, cancel native dialogs
  for (let i = 0; i < 3; i++) { key("Escape"); await sleep(300); }
  await a.js(`document.querySelectorAll("dialog[open]").forEach(d => d.close())`);
  if (!(await a.js("return document.title")).startsWith("cube")) {
    await a.js(`[...document.querySelectorAll("#doc-tabs [data-dt]")].find(t => t.textContent.includes("cube"))?.click()`);
    await sleep(1200);
  }
}

// D3: a shortcut the shell owns fires once (Ctrl+, = Settings)
await a.js(`window.__dtKeys = 0; window.addEventListener("keydown", e => { if (e.ctrlKey && e.key === ",") window.__dtKeys++; }, true); window.__dtCalls.length = 0`);
x(`xdotool search --name 'MöbiusCAD' windowactivate --sync`); await sleep(300);
key("ctrl+comma"); await sleep(1500);
const set = await a.js(`return { open: !!document.querySelector("#prefs-dlg[open]"), keys: window.__dtKeys }`);
row("D3 Ctrl+,", set.open && set.keys === 0, `Settings open ${set.open}, page keydowns ${set.keys} (0 = the menu took it once)`);
shot("D3-settings");
key("Escape"); await sleep(400);

// D5: View ▸ Top via the menu changes the view
const cam0 = await a.js(`return window.__sv?.viewer?.camera?.position?.toArray?.() || null`);
await a.js(`window.__mcDesktopMenu("k:Ctrl+5")`); await sleep(1500);
shot("D5-top");
row("D5", null, `View ▸ Top sent; camera before ${JSON.stringify(cam0)} (see D5-top.png)`);

// D6: Help ▸ Report a problem goes to the system browser
await a.js(`window.__dtCalls.length = 0`);
const rep = items.find(i => i.id.startsWith("u:"));
if (rep) {
  await a.js(`window.__mcDesktopMenu(${JSON.stringify(rep.id)})`); await sleep(1500);
  const here = await a.js("return location.href");
  row("D9", here.startsWith("http://127.0.0.1"), `${rep.label}: the window stays on ${here} (the link goes to xdg-open)`);
}

// D13: right-click on the canvas shows no WebKit menu
x(`xdotool mousemove 800 500 click 3`); await sleep(800);
shot("D13-rightclick");
row("D13", null, "right-click on the model: see D13-rightclick.png (no WebKit Reload/Inspect menu)");
key("Escape");

await a.quit();
report("menus.md", "Installed app: menus and keys");
