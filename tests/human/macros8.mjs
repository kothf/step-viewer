// Macro questions, files out and in by hand (FRS-scripting SC9a, AT-SC9-*): every step in the app is a click or key press.
// MA-31 a value question: a refused value is named under the field and kept, "1 in" is taken, Esc on a second one stops the run;
// MA-32 a choice and a yes or no question: the arrow keys move the choice, No answers false, the console shows both;
// MA-33 a pick question: the Macros window steps aside, the bar counts the picked face, Done hands it to the macro;
// MA-34 a file question: a CSV chosen in the window gives the macro its rows, which become holes;
// MA-35 part.insert of a STEP model chosen in a model question adds an imported body;
// MA-36 part.export saves STL and 3MF files whose sizes and contents fit the part; the window and bar have no serious axe findings.
import { open, snap, check, finish, screenOf, clickAt } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
import { faceSpot } from "./funclib.mjs";
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { browser, pg } = await open("macros8");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const until = async (f, n = 1500) => { for (let i = 0; i < n; i++) { const s = await macState(); if (f(s)) return s; await pg.waitForTimeout(100); } return macState(); };
const out = () => pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent);
const feats = () => pg.evaluate(() => window.__sv.model?.store?.doc.features.map(f => ({ type: f.type, depth: f.depth?.v })) ?? []);
let runs = 0;
const start = async code => {
  await pg.click("#mac-dlg [data-a=clear]");
  await pg.fill("#mac-code", code);
  runs = (await macState()).runs;
  await pg.click("#mac-dlg [data-a=run]");
};
const ended = () => until(s => s.runs > runs && !s.running);
const asked = () => pg.waitForSelector("#mac-ask[open]", { timeout: 30000 });

await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
await pg.click("#mac-dlg [data-a=new]");

// MA-31: value question.
await start(`const p = mc.newPart("Plate");\nconst s = p.sketch("XY");\ns.rect(0, 0, 100, 60);\np.extrude(s, await mc.ask.value("Plate thickness?", 20, { min: 1, max: 50 }));`);
await asked();
const first = await pg.evaluate(() => ({ focus: document.activeElement?.dataset.k, value: document.querySelector("#mac-ask [data-k=v]").value }));
await pg.keyboard.type("80");
await pg.keyboard.press("Enter");
const refused = await pg.evaluate(() => ({ bad: document.querySelector("#mac-ask-bad").textContent, kept: document.querySelector("#mac-ask [data-k=v]").value, open: !!document.querySelector("#mac-ask[open]") }));
await snap(pg, "ma31-refused");
await pg.fill("#mac-ask [data-k=v]", "1 in");
await pg.keyboard.press("Enter");
const r31 = await ended();
const depth31 = (await feats()).find(f => f.type === "extrude")?.depth;
await start(`part.edit(part.feature(part.features().find(f => f.type === "extrude").id), { depth: await mc.ask.value("Depth?", 5) });`);
await asked();
await pg.keyboard.press("Escape");
const r31b = await ended();
const depth31b = (await feats()).find(f => f.type === "extrude")?.depth;
check("MA-31", first.focus === "v" && first.value === "20" && /50/.test(refused.bad) && refused.kept === "80" && refused.open && r31.lastResult?.ok && Math.abs(depth31 - 25.4) < 1e-9
  && r31b.lastResult?.stopped === "user" && Math.abs(depth31b - 25.4) < 1e-9,
  "a refused value is named and kept, 1 in is taken, Esc stops the run and changes nothing", JSON.stringify({ first, refused, depth31, stopped: r31b.lastResult?.stopped, depth31b }));

// MA-32: choice and yes or no.
await start(`const m = await mc.ask.choice("Material?", ["Steel C45 (normalized)", "Aluminium 6061", "Copper"]);\nconst y = await mc.ask.yesNo("Round the edges?");\nlog("material", m, "round", y);`);
await asked();
await pg.keyboard.press("ArrowDown");
const radio = await pg.evaluate(() => document.querySelector("#mac-ask input[name=mac-askc]:checked")?.value);
await pg.keyboard.press("Enter");
await pg.waitForFunction(() => document.querySelector("#mac-ask [data-a=no]"), null, { timeout: 30000 });
await snap(pg, "ma32-yesno");
await pg.click("#mac-ask [data-a=no]");
const r32 = await ended();
const o32 = await out();
check("MA-32", radio === "1" && r32.lastResult?.ok && /material Aluminium 6061 round false/.test(o32), "the arrows move the choice and No answers false", JSON.stringify({ radio, out: o32.slice(-160) }));

// MA-33: pick a face.
await start(`const sel = await mc.ask.pick("Pick the top face", { kind: "face", count: 1 });\nlog("faces", sel.faces.length, part.owner(sel.faces[0])?.name);`);
await pg.waitForSelector("#mac-pick", { timeout: 30000 });
const aside = await pg.evaluate(() => { const d = document.querySelector("#mac-dlg"); return !d.open || getComputedStyle(d).visibility === "hidden" || d.classList.contains("aside") || d.inert; });
const before = await pg.evaluate(() => ({ n: document.querySelector("#mac-pick [data-v=n]").textContent, off: document.querySelector("#mac-pick [data-a=done]").disabled }));
// the model on screen (the first build can still be on its way) and a point in its top face
await pg.waitForFunction(() => window.__sv.model.last()?.faceNames?.some(n => n.endsWith(":end")) && window.__sv.viewer.parts.length > 0, null, { timeout: 60000 });
const top = await screenOf(pg, await faceSpot(pg, ":end"));
await clickAt(pg, top);
await pg.waitForFunction(() => !document.querySelector("#mac-pick [data-a=done]").disabled, null, { timeout: 5000 }).catch(() => {});
const after = await pg.evaluate(() => document.querySelector("#mac-pick [data-v=n]").textContent);
const axeBar = await axeOf(pg, "#mac-pick");
await snap(pg, "ma33-pick");
await pg.click("#mac-pick [data-a=done]", { timeout: 5000 }).catch(async () => { await snap(pg, "ma33-nopick"); await pg.click("#mac-pick [data-a=cancel]"); });
const r33 = await ended();
const o33 = await out();
const back = await pg.evaluate(() => document.querySelector("#mac-dlg")?.open && !document.querySelector("#mac-pick"));
check("MA-33", aside && before.off && /^1 /.test(after) && r33.lastResult?.ok && /faces 1 Extrude/.test(o33) && back && axeBar.length === 0,
  "the window steps aside, the bar counts the picked face and Done hands it over", JSON.stringify({ aside, before, after, out: o33.slice(-120), back, axeBar }));

// MA-34: a CSV file.
const dir = mkdtempSync(join(tmpdir(), "ma34-"));
const csv = join(dir, "holes.csv");
writeFileSync(csv, "x,y\n20,15\n80,15\n80,45\n20,45\n");
await start(`const f = await mc.ask.file("Hole positions?", { accept: ["csv"] });\nconst pts = f.text.trim().split("\\n").slice(1).map(l => l.split(",").map(Number));\nconst top = await part.face({ kind: "plane", normal: [0, 0, 1] });\npart.hole(top, pts, { size: "M6", end: "through" });\nlog("holes", pts.length);`);
await asked();
const okOff = await pg.evaluate(() => document.querySelector("#mac-ask [data-a=ok]").disabled);
const axeAsk = await axeOf(pg, "#mac-ask");
await pg.setInputFiles("#mac-ask [data-a=file]", csv);
await pg.waitForFunction(() => !document.querySelector("#mac-ask [data-a=ok]").disabled, null, { timeout: 5000 }).catch(() => {});
await snap(pg, "ma34-file");
await pg.click("#mac-ask [data-a=ok]");
const r34 = await ended();
const o34 = await out();
const holes = (await feats()).filter(f => f.type === "hole").length;
check("MA-34", okOff && r34.lastResult?.ok && /holes 4/.test(o34) && holes === 1 && axeAsk.length === 0, "a chosen CSV gives the macro its rows, which become a hole feature", JSON.stringify({ okOff, ok: r34.lastResult?.ok, err: r34.lastResult?.error, out: o34.slice(-160), holes, axeAsk }));

// MA-35: insert a STEP model.
const step = "node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp";
await start(`await part.insert("Model to insert?");\nlog("bodies", (await part.build()).bodies);`);
await asked();
await pg.setInputFiles("#mac-ask [data-a=file]", step);
await pg.waitForFunction(() => !document.querySelector("#mac-ask [data-a=ok]").disabled, null, { timeout: 5000 }).catch(() => {});
await pg.click("#mac-ask [data-a=ok]");
const r35 = await ended();
const o35 = await out();
const imports = (await feats()).filter(f => f.type === "import").length;
check("MA-35", r35.lastResult?.ok && imports === 1 && /bodies 2/.test(o35), "the chosen STEP comes in as a second body", JSON.stringify({ ok: r35.lastResult?.ok, err: r35.lastResult?.error, out: o35.slice(-160), imports }));

// MA-36: export STL and 3MF.
await start(`const a = await part.export("stl", { name: "plate", quality: "coarse" });\nconst b = await part.export("3mf", { name: "plate" });\nlog("sizes", a.size, b.size);`);
const files = [];
pg.on("download", d => files.push(d));
const r36 = await ended();
await pg.waitForTimeout(1000);
const got = {};
for (const d of files) { const p = await d.path(); got[d.suggestedFilename()] = p ? readFileSync(p) : null; }
const stl = got["plate.stl"], mf = got["plate.3mf"];
const tris = stl ? stl.readUInt32LE(80) : 0;
check("MA-36", r36.lastResult?.ok && !!stl && stl.length === 84 + 50 * tris && tris >= 12 && !!mf && mf[0] === 0x50 && mf[1] === 0x4b,
  "STL and 3MF files are saved and fit the part", JSON.stringify({ ok: r36.lastResult?.ok, err: r36.lastResult?.error, names: Object.keys(got), stl: stl?.length, tris, mf: mf?.length }));

await finish(browser, pg);
