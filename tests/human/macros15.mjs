// Studies from macros by hand (FRS-scripting AT-SC12d-7): every step is a click or key press.
// MA-60 a macro sets up a static study of a steel bar and solves it: stress and tip displacement near beam theory;
// MA-61 the study the macro made is on the Simulation tab with its support and load;
// MA-62 a macro lists the studies and solves the thermal one it adds: the rise matches QL/(kA);
// MA-63 solving a study with no material stops with a plain message and leaves the part as it was.
import { open, snap, check, finish } from "./lib.mjs";

const { browser, pg } = await open("macros15");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 3000; i++) { const s = await macState(); if (s.finished >= n) return s; await pg.waitForTimeout(100); } return macState(); };
const out = () => pg.evaluate(() => document.querySelector("#mac-dlg .mac-out")?.textContent ?? "");
let runs = 0;
const macro = async code => {
  await pg.click("#mac-dlg [data-a=new]");
  await pg.fill("#mac-code", code);
  await pg.click("#mac-dlg [data-a=run]");
  return runDone(++runs);
};
const openMacros = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu button[data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
};
const closeMacros = async () => { await pg.click("#mac-dlg [data-a=close]"); await pg.waitForSelector("#mac-dlg[open]", { state: "detached" }).catch(() => {}); };
const studies = () => pg.evaluate(() => (window.__sv.model?.store?.doc.studies ?? []).map(s => `${s.name}:${s.kind}:${s.supports.length}/${s.loads.length}`));

// MA-60: steel bar 200 long (X), 20 high (Y), 10 deep (Z), held at one end, 100 N down Y at the other.
// FL³/3EI = 100·200³/(3·210000·10·20³/12) = 0.190 mm; root stress 6FL/(bh²) = 30 MPa.
await openMacros();
const r60 = await macro(`const p = mc.newPart("Bar");
p.material = "Steel S235JR";
const s = p.sketch("YZ");
s.rect(0, 0, 20, 10);
const bar = p.extrude(s, 200);
const st = p.newStudy("static", "Bending");
st.fixed(bar.face("start"));
st.force(bar.face("end"), [0, -100, 0]);
const r = await p.solve(st);
log("stress", r.maxStress.toFixed(1), "MPa; tip", r.maxDisplacement.toFixed(3), "mm; sf", r.safetyFactor.toFixed(1), "; passes", r.passes);`);
const o60 = await out();
const m60 = /tip ([\d.]+) mm/.exec(o60);
const img60 = await snap(pg, "static-solved");
check("MA-60", r60.lastResult?.ok && m60 && Math.abs(+m60[1] / 0.1905 - 1) < 0.08, "The macro's static study solves; the tip moves about FL³/3EI", o60.slice(-300), img60);
await closeMacros();

// MA-61
await pg.click("#cm [data-cm-tab=simulation], #cm-tabs [data-tab=simulation]").catch(() => {});
await pg.waitForTimeout(800);
const s61 = await studies();
const img61 = await snap(pg, "simulation-tab");
check("MA-61", s61.join() === "Bending:static:1/1", "The study the macro made is in the part with one support and one load", s61, img61);

// MA-62: thermal study on the same bar, 20 °C at one end, 5 W at the other; rise = QL/(kA) = 5·200/(k·200).
await openMacros();
const r62 = await macro(`const p = mc.part;
const bar = p.feature("Extrude1");
const st = p.newStudy("thermal", "Warm");
st.temperature(bar.face("start"), 20);
st.heat(bar.face("end"), "5 W");
const r = await p.solve("Warm");
log(p.studies().map(x => x.name).join(", "));
log("max", r.maxTemp.toFixed(2), "heat", r.heatIn.toFixed(2));`);
const o62 = await out();
const m62 = /max ([\d.]+)/.exec(o62);
const k = await pg.evaluate(() => window.__sv.model.store.doc.material?.k ?? null);
const rise = k ? 5 * 200 / (k * 1e-3 * 200) : null;
const img62 = await snap(pg, "thermal-solved");
check("MA-62", r62.lastResult?.ok && /Bending, Warm/.test(o62) && m62 && rise && Math.abs((+m62[1] - 20) / rise - 1) < 0.03,
  "The macro lists both studies and the thermal rise matches QL/(kA)", { out: o62.slice(-300), k, rise }, img62);

// MA-63: a new part with no material.
const before = await macro(`const p = mc.newPart("Plain");\nconst s = p.sketch("XY");\ns.rect(0, 0, 50, 20);\np.extrude(s, 10);`);
void before;
const r63 = await macro(`const p = mc.part;\nconst st = p.newStudy();\nst.fixed(p.feature("Extrude1").face("bottom"));\nst.force(p.feature("Extrude1").face("top"), 50);\nawait p.solve(st);`);
const s63 = await studies();
const img63 = await snap(pg, "no-material");
check("MA-63", !r63.lastResult?.ok && /material/i.test(r63.lastResult?.error ?? "") && !/E-SIM|undefined/.test(r63.lastResult?.error ?? "") && s63.length === 0,
  "Solving with no material stops with a plain message; the part keeps no half-made study", { error: r63.lastResult?.error, studies: s63 }, img63);

await finish(browser, pg);
