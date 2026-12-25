// The strip of steps on top of a study (design review item 13): ticks what is done, marks the next step, starts it on a
// click; rare sections start folded. Real clicks; __sv is only read.
import { open, snap, check, finish, idle, makeBlock, clickAt, screenOf } from "./lib.mjs";
const { browser, pg } = await open("studysteps");
await pg.evaluate(() => localStorage.removeItem("mc:simFold"));
await makeBlock(pg);
await pg.click("#cm-t-simulation"); await pg.waitForTimeout(400);
const steps = () => pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-steps li")].map(l => l.querySelector("button > span:nth-child(2)").textContent + (l.classList.contains("done") ? "+" : l.classList.contains("cur") ? "*" : "") + (l.querySelector("button").disabled ? "-" : "")).join(" "));
const shut = () => pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-fold")].map(b => b.textContent + (b.getAttribute("aria-expanded") === "true" ? "" : " shut")));
const step = async k => { await pg.click(`#sim-tree .sim-steps [data-step="${k}"]`); await pg.waitForTimeout(500); };
await pg.click('[data-s="new"]'); await pg.waitForTimeout(600);
const s0 = await steps(), f0 = await shut(), im0 = await snap(pg, "new");
check("ST-1", s0 === "Material* Supports Loads Solve- Results-" && ["Accuracy shut", "Fatigue shut", "3D printed shut"].every(x => f0.includes(x)) && f0.includes("Supports"), "a new study starts with its five steps, the first one marked; rare sections are folded", { s0, f0 }, im0);
await step("mat"); await pg.waitForSelector("#mat-dlg[open]"); await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300); await pg.click("#mat-dlg .mat-list li[data-i]"); await pg.click('#mat-dlg [data-a="ok"], #mat-dlg button[value="ok"]'); await idle(pg);
const s1 = await steps();
await step("support"); const p1 = await pg.$eval("#sim-pm h3", e => e.textContent);
await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.click("#sim-pm .pm-ok"); await pg.waitForTimeout(400); const s2 = await steps();
await step("load"); await clickAt(pg, await screenOf(pg, [0, 0, 20])); await pg.click("#sim-pm .pm-ok"); await pg.waitForTimeout(400); const s3 = await steps();
check("ST-2", s1.startsWith("Material+ Supports*") && /Fixed/.test(p1) && s2.startsWith("Material+ Supports+ Loads*") && s3 === "Material+ Supports+ Loads+ Solve* Results-", "each step starts what it needs and gets its tick", { s1, p1, s2, s3 }, await snap(pg, "ready"));
await step("solve"); await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 300000 }); await pg.waitForTimeout(600);
const s4 = await steps(); await step("results"); await pg.waitForTimeout(900); const at = await pg.evaluate(() => { const r = document.querySelector("#sim-tree .sim-res").getBoundingClientRect(), t = document.querySelector("#viewport").getBoundingClientRect(), n = document.querySelector("#sim-tree .sim-steps").getBoundingClientRect(); return { top: Math.round(r.top - t.top), strip: Math.round(n.top - t.top), wide: document.querySelector("#tab-sim").scrollWidth - document.querySelector("#tab-sim").clientWidth }; });
check("ST-3", s4 === "Material+ Supports+ Loads+ Solve+ Results+" && at.top < 500 && at.strip >= -1 && at.strip < 60 && at.wide <= 0, "Solve ticks the last two; Results scrolls to them with the strip in sight", { s4, at }, await snap(pg, "solved"));
await pg.click('#sim-tree .sim-fold:has-text("Accuracy")'); await pg.waitForTimeout(200); const f1 = await shut(); await pg.reload(); const kept = await pg.evaluate(() => localStorage.getItem("mc:simFold"));
check("ST-4", f1.includes("Accuracy") && !/sim-acc/.test(kept ?? "") === false || /thermal:sim-acc/.test(kept ?? ""), "a section opened by hand stays open", { f1, kept });
await finish(browser, pg);
const { browser: b2, pg: p2 } = await open("studysteps2");
await makeBlock(p2); await p2.click("#lang-btn"); await p2.waitForTimeout(500); await p2.click("#cm-t-simulation"); await p2.waitForTimeout(300);
const out = {};
for (const [mode, btn] of [["structural", "newmodal"], ["thermal", "newthermal"], ["flow", "newflow"]]) { await p2.click(`[data-s="mode-${mode}"]`); await p2.waitForTimeout(300); await p2.click(`#sim-tools [data-s="${btn}"]`); await p2.waitForTimeout(600); out[mode] = await p2.evaluate(() => ({ s: [...document.querySelectorAll("#sim-tree .sim-steps li button > span:nth-child(2)")].map(e => e.textContent).join(" "), wide: document.querySelector("#tab-sim").scrollWidth - document.querySelector("#tab-sim").clientWidth, cut: [...document.querySelectorAll("#sim-tree .sim-steps button")].filter(b => b.scrollWidth > b.clientWidth + 1).length })); await snap(p2, `ru-${mode}`); }
check("ST-5", Object.values(out).every(o => o.s && !/[A-Za-z]{3}/.test(o.s) && o.wide <= 0 && o.cut === 0), "modal, thermal and flow studies have their own steps, in Russian too", out);
await finish(b2, p2);
