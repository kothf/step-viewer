// Settings ▸ Assemblies and ▸ Analysis (1.917.0), by hand: both pages' defaults, a new thermal study and a new wind tunnel
// taking the values set there, the Move panel's Collision detection showing in Settings, Reset page, Russian, axe and stutter.
import { open, snap, check, finish, idle, makeBlock } from "./lib.mjs";
import { axeOf, stutterOf } from "./appuxlib.mjs";
const { browser, pg } = await open("simprefs");
const settings = async page => { await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg[open]"); await pg.click(`#pt-${page}`); await pg.waitForTimeout(300); };
const shownAll = page => pg.evaluate(p => Object.fromEntries([...document.querySelectorAll(`#pp-${p} [data-p]`)].map(e => [e.dataset.p, e.type === "checkbox" ? e.checked : e.value])), page);
const ok = async () => { await pg.click('#prefs-dlg [data-a="ok"]'); await pg.waitForSelector("#prefs-dlg[open]", { state: "detached" }); };

// SP-1: both pages show the usual defaults.
await settings("assemblies");
const asm1 = await shownAll("assemblies");
const axeA = await axeOf(pg, "#prefs-dlg"), stA = await stutterOf(pg, "#pp-assemblies");
await settings("analysis");
const an1 = await shownAll("analysis");
const img1 = await snap(pg, "analysis-page");
const axeB = await axeOf(pg, "#prefs-dlg"), stB = await stutterOf(pg, "#pp-analysis");
check("SP-1", asm1.asmCollide === false && asm1.toolboxAuto === true && asm1.asmBom === "top" && an1.simPasses === "3" && an1.simAmbient === "25" && an1.simAuto === true && an1.flowLevel === "4" && an1.tunnelLevel === "2" && an1.windSpeed === "10",
  "Assemblies: no collision, Toolbox follows holes, top level BOM; Analysis: 3 passes, 25 °C, solve on change, levels 4 and 2, 10 m/s", { asm1, an1 }, img1);

// SP-2: values set there are what new studies start with.
await pg.selectOption('#pp-analysis [data-p="simPasses"]', "2");
await pg.fill('#pp-analysis [data-p="simAmbient"]', "35");
await pg.selectOption('#pp-analysis [data-p="tunnelLevel"]', "3");
await pg.fill('#pp-analysis [data-p="windSpeed"]', "25");
await ok();
await makeBlock(pg, 80, 50, 20);
await idle(pg);
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.click('#sim-tree [data-a="newthermal"]').catch(() => pg.click('#sim-tools [data-s="newthermal"]'));
await pg.waitForTimeout(400);
const th = await pg.evaluate(() => { const st = window.__sv.modeller.store.doc.studies.at(-1); return { kind: st.kind, passes: st.settings.passes, ambient: st.settings.ambient, shown: document.querySelector('#sim-tree [data-k="ambient"]')?.value ?? null }; });
const img2 = await snap(pg, "new-thermal");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newtunnel"]').catch(() => pg.click('#sim-tools [data-s="newtunnel"]'));
await pg.waitForTimeout(400);
const fl = await pg.evaluate(() => { const f = window.__sv.sim.state().flow; return { level: f.level, speed: f.tunnel?.speed }; });
const img3 = await snap(pg, "new-tunnel");
check("SP-2", th.kind === "thermal" && th.passes === 2 && th.ambient === 35 && fl.level === 3 && fl.speed === 25,
  "a new thermal study has 2 passes at 35 °C; a new wind tunnel level 3 at 25 m/s", { th, fl }, img2, img3);

// SP-3: Reset page puts the defaults back; studies made before keep their values.
await settings("analysis");
await pg.click('#prefs-dlg [data-a="reset"]');
const an3 = await shownAll("analysis");
await ok();
const kept = await pg.evaluate(() => window.__sv.modeller.store.doc.studies.find(s => s.kind === "thermal")?.settings.ambient);
check("SP-3", an3.simAmbient === "25" && an3.tunnelLevel === "2" && kept === 35, "Reset page goes back to 25 °C and level 2; the study made before keeps 35 °C", { an3, kept });

// SP-4: Russian pages, axe and the stutter check.
await pg.evaluate(() => localStorage.setItem("sv:lang", "ru"));
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await settings("assemblies");
const ruA = await pg.$eval("#pp-assemblies", e => e.innerText);
await settings("analysis");
const ruB = await pg.$eval("#pp-analysis", e => e.innerText);
const img4 = await snap(pg, "russian");
const english = (ruA + "\n" + ruB).split("\n").filter(l => /[A-Za-z]{4,}/.test(l));
check("SP-4", !english.length && !axeA.length && !axeB.length && !stA.length && !stB.length, "Russian pages fully translated; axe and the stutter check find nothing", { english, axeA, axeB, stA, stB }, img4);
await pg.evaluate(() => localStorage.setItem("sv:lang", "en"));
await finish(browser, pg);
