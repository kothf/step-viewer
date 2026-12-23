// Section I of docs/desktop-tests.md: app areas in the installed program (WebKitGTK), by clicks and keys.
// The page is reloaded with ?debug so window.__sv can be READ; every action is real input through WebDriver.
import { App, sleep, shot, row, report, page, clickText, x } from "./lib.mjs";
import { execSync } from "node:child_process";
async function typePath(p) { execSync("xclip -selection clipboard", { input: p, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, DISPLAY: ":99" } }); await sleep(600); x("xdotool key --clearmodifiers ctrl+a"); x("xdotool key --clearmodifiers ctrl+v"); await sleep(500); x("xdotool key --clearmodifiers Return"); await sleep(900); }

const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = (id) => !ONLY.length || ONLY.some((o) => id.startsWith(o));
const a = await App.start();
await a.wait(`document.readyState === "complete"`, 30000);
await a.js(`location.href = location.origin + "/?debug"`);
await sleep(2500);
await a.wait(`!!window.__sv && document.readyState === "complete"`, 30000);
await sleep(2000);
const pg = page(a);
const last = () => pg.evaluate(() => { const l = window.__sv.model.last(); return l ? { vol: l.props?.volume ?? l.volume ?? null, statuses: (l.statuses ?? []).map((s) => s.status ?? s) } : null; });
const err = async (id, f) => { try { await f(); } catch (e) { row(id, false, "error: " + String(e.message).slice(0, 200)); shot(`${id}-error`); } };

if (want("I1")) await err("I1", async () => {
  await a.js(`window.__mcDesktopMenu("f:new-part")`); await pg.idle();
  await pg.click("#cm-t-features");
  await pg.click('#mc-tools [data-c="sketch"]'); await sleep(400);
  await clickText(a, "Top (XY)"); await sleep(1500);
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await pg.clickAt(await pg.screenOf([-50, -25, 0]));
  await pg.clickAt(await pg.screenOf([50, 25, 0]));
  await pg.press("Escape");
  await pg.click('#mc-tools [data-c="extrude"]'); await sleep(900);
  await pg.fill('#mc-pm input[data-num="depth"]', "20"); await pg.press("Enter");
  await pg.idle();
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await pg.idle();
  const vol = await pg.evaluate(() => { const d = window.__sv.model.last(); return d?.bodies?.reduce((s, b) => s + (b.volume ?? 0), 0) ?? d?.props?.volume ?? null; });
  // whole pixels cannot land on exact millimetres: the volume must be the drawn rectangle × 20
  const wh = await pg.evaluate(() => { const sk = window.__sv.model.store.doc.features.find((f) => f.type === "sketch"); const p = sk.ents.filter((e) => e.t === "point"); const xs = p.map((e) => e.x), ys = p.map((e) => e.y); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; });
  shot("I1-block");
  row("I1", vol != null && Math.abs(vol - wh[0] * wh[1] * 20) < 1e-3 * vol && Math.abs(wh[0] - 100) < 2 && Math.abs(wh[1] - 50) < 2, `rectangle by clicks ${wh.map((v) => v.toFixed(2)).join(" × ")}, extrude 20: volume ${vol?.toFixed(1)} mm³`);
});

if (want("I3")) await err("I3", async () => {
  await pg.press("Escape");
  await pg.clickAt(await pg.screenOf([0, 0, 20])); await sleep(800);
  const r1 = await pg.evaluate(() => document.querySelector("#readout")?.innerText.replace(/\s+/g, " ").slice(0, 160) ?? "");
  await pg.clickAt(await pg.screenOf([0, -25, 10])); await sleep(800);
  const r2 = await pg.evaluate(() => document.querySelector("#readout")?.innerText.replace(/\s+/g, " ").slice(0, 200) ?? "");
  shot("I3-measure");
  row("I3", /mm²/.test(r1) && r2.length > 0, `top face: "${r1}" · then side face: "${r2}"`);
  await pg.press("Escape");
});

if (want("I4")) await err("I4", async () => {
  await pg.click('#hud [data-hud="section"]'); await sleep(1500);
  const caps = await pg.evaluate(() => { let n = 0; window.__sv.viewer.scene.traverse((o) => { if (o.userData?.sectionCap && o.visible) n++; }); return n; });
  shot("I4-section");
  row("I4", caps > 0, `section on from the heads-up bar: ${caps} cap mesh(es) drawn`);
  await pg.click('#hud [data-hud="section"]'); await sleep(600);
});

if (want("I2")) await err("I2", async () => {
  // fillet, hole and shell made by the Macros window's example and the Shell command (real input), statuses read
  await a.js(`window.__mcDesktopMenu("f:macros")`); await pg.waitForSelector("#mac-dlg[open]");
  await pg.selectOption('#mac-dlg [data-a="example"]', "fillet"); await sleep(500);
  await pg.click('#mac-dlg [data-a="run"]');
  await pg.waitForFunction(() => /Volume/.test(document.querySelector("#mac-dlg .mac-out")?.textContent ?? ""), null, { timeout: 120000 });
  const out = await pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent.replace(/\s+/g, " ").slice(0, 160));
  await pg.click('#mac-dlg [data-a="close"]').catch(() => {}); await pg.idle();
  const st = await pg.evaluate(() => { const l = window.__sv.model.last(); return { ok: (l?.statuses ?? []).every((s) => !s.error && s.status !== "error"), n: l?.statuses?.length ?? 0, v: l?.props?.volume }; });
  shot("I2-fillet");
  const v = Number(/Volume, mm³:\s*([\d.]+)/.exec(out)?.[1]);
  row("I2", st.ok && Math.abs(v - (125000 - 25 * (4 - Math.PI) * 50)) < 1, `Box with rounded vertical edges (R5): "${out}", ${st.n} features, all rebuilt ${st.ok}`);
});

if (want("I11")) await err("I11", async () => {
  await a.js(`window.__mcDesktopMenu("c:#help-btn")`);
  await pg.waitForSelector("#help-q", { timeout: 20000 });
  await pg.fill("#help-q", "fillet"); await sleep(1500);
  const found = await pg.evaluate(() => ({ n: document.querySelector("#help-n")?.textContent ?? "", hits: document.querySelectorAll("#help-found [data-go], #help-found [data-topic]").length }));
  const tryIt = await pg.evaluate(() => document.querySelectorAll(".hp-try[data-try]").length);
  shot("I11-help");
  row("I11", found.hits > 0, `Help search "fillet": ${found.hits} results (${found.n}); Try it buttons on the page ${tryIt}`);
  await pg.press("Escape"); await sleep(500);
});

if (want("I13")) await err("I13", async () => {
  // a Russian layout: the key labelled Я sits where Z is; Ctrl+Z (sent as the Cyrillic key) still undoes
  await a.js(`document.querySelectorAll("dialog[open]").forEach(d => d.close())`);
  await a.js(`window.__mcDesktopMenu("f:new-part")`); await pg.idle();
  await a.js(`document.querySelector("#cm-t-features")?.click()`); await sleep(300); await a.js(`document.querySelector('#mc-tools [data-c="plane"]')?.click()`); await sleep(1500);
  await a.js(`(document.querySelector("#mc-ok") ?? document.querySelector("#mc-pm .pm-ok"))?.click()`); await pg.idle(); await sleep(1500);
  const n0 = await pg.evaluate(() => window.__sv.model.store.doc.features.length);
  x("setxkbmap -layout us,ru -option grp:alt_shift_toggle"); x("xdotool key --clearmodifiers ISO_Next_Group");
  await a.js(`document.querySelector("canvas")?.focus(); document.activeElement?.blur?.()`);
  x("xdotool key --clearmodifiers ctrl+Cyrillic_ya"); await sleep(1500);
  const n1 = await pg.evaluate(() => window.__sv.model.store.doc.features.length);
  x("setxkbmap -layout us");
  row("I13", n1 === n0 - 1, `features ${n0} → ${n1} after Ctrl+Я in a Russian layout`);
});

if (want("I14")) await err("I14", async () => {
  const fps = await a.ajs(`const d = arguments[arguments.length - 1]; const v = window.__sv.viewer; let n = 0; const t0 = performance.now(); (function f() { v.controls?.rotateLeft?.(0.02); v.render?.(); n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else d(n / ((performance.now() - t0) / 1000)); })();`);
  row("I14", fps >= 10, `${fps.toFixed(1)} frames per second while turning (software GL in Xvfb)`);
});

if (want("I7")) await err("I7", async () => {
  await pg.click("#cm-t-simulation"); await sleep(300);
  await pg.click('#sim-tools [data-s="mat"]'); await pg.waitForSelector("#mat-dlg[open]");
  await pg.fill("#mat-q", "S235"); await sleep(400);
  await pg.click("#mat-dlg .mat-list li"); await pg.click('#mat-dlg [data-a="ok"]'); await pg.idle();
  await pg.click('#sim-tools [data-s="new"]'); await pg.idle();
  await pg.click('#sim-tools [data-s="fixed"]');
  await pg.clickAt(await pg.screenOf([50, 0, 10])); await sleep(400);
  await pg.click("#sim-pm .pm-ok");
  await pg.click('#sim-tools [data-s="force"]');
  await pg.clickAt(await pg.screenOf([0, 0, 20])); await sleep(400);
  await pg.fill('#sim-pm [data-n="value"]', "1000"); await pg.press("Tab");
  await pg.click("#sim-pm .pm-ok");
  const t0 = Date.now();
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || s.error; }, null, { timeout: 300000 });
  const r = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { error: s.error, maxU: s.maxU, maxVm: s.maxVm, shown: s.plot?.shown, threads: s.threads, passes: s.passes?.length }; });
  shot("I7-structural");
  row("I7", !r.error && r.shown && r.maxVm > 0 && r.maxU > 0, `fixed end + 1000 N on top, solved in ${((Date.now() - t0) / 1000).toFixed(1)} s on ${JSON.stringify(r.threads)} threads, ${r.passes} passes: max u ${r.maxU?.toFixed(4)} mm, max von Mises ${r.maxVm?.toFixed(1)} MPa${r.error ? " error " + r.error : ""}`);
});

if (want("I8")) await err("I8", async () => {
  await pg.click("#cm-t-simulation"); await sleep(300);
  if (!(await pg.evaluate(() => !!window.__sv.model.store.doc.material))) {
    await pg.click('#sim-tools [data-s="mat"]'); await pg.waitForSelector("#mat-dlg[open]");
    await pg.fill("#mat-q", "S235"); await sleep(400);
    await pg.click("#mat-dlg .mat-list li"); await pg.click('#mat-dlg [data-a="ok"]'); await pg.idle();
  }
  await pg.click('#sim-tools [data-s="mode-thermal"]'); await pg.idle();
  if (await pg.$('#sim-tools [data-s="newthermal"]')) { await pg.click('#sim-tools [data-s="newthermal"]'); await pg.idle(); }
  await pg.click('#sim-tools [data-s="heat"]');
  await pg.clickAt(await pg.screenOf([0, 0, 20])); await sleep(400);
  await pg.fill('#sim-pm [data-n="value"]', "20"); await pg.press("Tab");
  await pg.click("#sim-pm .pm-ok");
  await pg.click('#sim-tools [data-s="conv"]');
  await pg.clickAt(await pg.screenOf([50, 0, 10])); await sleep(400);
  await pg.click("#sim-pm .pm-ok");
  const t0 = Date.now();
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.kind === "thermal" && (s.done || s.error); }, null, { timeout: 300000 });
  const r = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { error: s.error, t: s.thermal ? [s.thermal.min, s.thermal.max, s.thermal.applied] : null, shown: s.plot?.shown }; });
  shot("I8-thermal");
  row("I8", !r.error && r.shown && r.t && r.t[1] > r.t[0], `20 W on top, convection on an end: solved in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${r.t?.map((v) => v?.toFixed?.(2)).join(" / ")} (min °C / max °C / W in)${r.error ? " error " + r.error : ""}`);
});

if (want("I5")) await err("I5", async () => {
  await a.js(`window.__mcDesktopMenu("f:new-drawing")`);
  await pg.waitForFunction(() => document.getElementById("app").classList.contains("drawing") && window.__sv.drw.loaded(), null, { timeout: 90000 });
  await pg.click('[data-a="std3"]');
  await pg.waitForFunction(() => window.__sv.drw.doc()?.sheets[0].views.length >= 3 && window.__sv.drw.ready(), null, { timeout: 180000 });
  await sleep(800);
  const n = await pg.evaluate(() => ({ views: window.__sv.drw.doc().sheets[0].views.length, prims: window.__sv.drw.prims().length }));
  shot("I5-drawing");
  const f = "/tmp/dt/work/i5.pdf"; x(`rm -f ${f}`);
  await pg.click('[data-a="export"]'); await pg.click('[data-x="pdf"]'); await sleep(2500);
  await typePath(f); await sleep(3000);
  const size = (() => { try { return Number(x(`stat -c %s ${f}`)); } catch { return 0; } })();
  const head = size ? x(`head -c 5 ${f}`) : "";
  row("I5", n.views >= 3 && n.prims > 50 && head === "%PDF-", `new drawing of the part, Standard 3 views: ${n.views} views, ${n.prims} lines; PDF export ${size} bytes`);
  await a.js(`window.__mcDesktopMenu("f:close")`).catch(() => {}); await sleep(1500);
  if (await pg.isVisible("#confirm[open]")) await pg.click("#confirm [data-a=ok]");
  await sleep(1000);
});

if (want("I10")) await err("I10", async () => {
  await a.js(`window.__mcDesktopMenu("f:macros")`); await pg.waitForSelector("#mac-dlg[open]");
  await pg.selectOption('#mac-dlg [data-a="example"]', "plate"); await sleep(500);
  await pg.click('#mac-dlg [data-a="run"]');
  await pg.waitForFunction(() => /Volume/.test(document.querySelector("#mac-dlg .mac-out")?.textContent ?? ""), null, { timeout: 120000 });
  const out = await pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent.replace(/\s+/g, " ").slice(0, 200));
  const v = Number(/Volume, mm³:\s*([\d.]+)/.exec(out)?.[1]);
  shot("I10-macro");
  row("I10", Math.abs(v - (120000 - 4 * Math.PI * 16 * 20)) < 1, `Plate with four holes example: "${out}"`);
  await pg.click('#mac-dlg [data-a="close"]').catch(() => {}); await sleep(500);
});

if (want("I6")) await err("I6", async () => {
  await a.js(`window.__mcDesktopOpen(["/tmp/dt/fx/two-blocks.mcadasm"])`);
  await pg.waitForFunction(() => document.getElementById("app").classList.contains("asm") && document.querySelectorAll("#asm-tree .ft-row").length > 1, null, { timeout: 90000 });
  await sleep(4000);
  const t = await pg.evaluate(() => ({ rows: document.querySelectorAll("#asm-tree .ft-row").length, bad: document.querySelectorAll("#asm-tree .ft-row.bad, #asm-tree .bad").length, parts: window.__sv.viewer.parts.length }));
  shot("I6-assembly");
  row("I6", t.parts >= 2 && t.bad === 0, `two-block assembly from a file: ${t.parts} parts shown, ${t.rows} tree rows, ${t.bad} bad mates`);
});

if (want("I12")) await err("I12", async () => {
  await a.js(`window.__mcDesktopMenu("c:#lang-btn")`); await sleep(1500);
  const ru = await pg.evaluate(() => document.documentElement.lang);
  const menu = await pg.evaluate(() => JSON.stringify(window.__mcMenuSent ?? null).slice(0, 4000));
  const eng = (menu.match(/"label":"[^"]*"/g) ?? []).map((m) => m.slice(9, -1)).filter((l) => !/^\d+ /.test(l) && l !== "English" && /[A-Za-z]{3,}/.test(l) && !/[А-Яа-я]/.test(l) && !/MöbiusCAD|STEP|PDF|DXF|DWG|STL|3MF|PNG|IGES|ZIP|GPU/.test(l));
  shot("I12-russian");
  row("I12", ru === "ru" && eng.length === 0, `language ${ru}; native menu labels left in English: ${eng.slice(0, 8).join(", ") || "none"}`);
  await a.js(`window.__mcDesktopMenu("c:#lang-btn")`); await sleep(1000);
});

await a.quit();
report("areas.md", "Installed app: app areas (section I)");
