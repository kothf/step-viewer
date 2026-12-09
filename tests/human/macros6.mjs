// Macros on many files by hand (FRS-scripting AT-SC4-7/8, FR-SC-087): every step in the app is a click or key press.
// The browser's own file and folder pickers cannot be clicked headless, so they are replaced by pickers that hand
// over files kept in the page (written back in place, as the real ones do).
// MA-19 Run on files…: three plates, the macro deepens the plate and removes the "Hole" cut; two are saved in place,
//       the one with no hole is named with its error and its line, and is not written;
// MA-20 a file the macro leaves as it was is reported unchanged and not written;
// MA-21 without a file picker (other browsers) Run on files… opens the file input, and changed files are downloaded;
// MA-22 Run on a folder… takes only part and assembly files from the folder;
// MA-23 Stop during a run on files leaves the files after the one being run alone;
// MA-24 with an empty macro the two buttons are off and say why.
import { writeFileSync } from "node:fs";
import { open, snap, check, finish, OUT } from "./lib.mjs";

const { browser, pg } = await open("macros6");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const downloads = [];
pg.on("download", d => downloads.push(d.suggestedFilename()));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const until = async (f, n = 3000) => { for (let i = 0; i < n; i++) { const s = await macState(); if (f(s)) return s; await pg.waitForTimeout(100); } return macState(); };
const out = () => pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent);
const type = async code => {
  await pg.click("#mac-dlg [data-a=new]");
  await pg.click("#mac-code");
  await pg.keyboard.press("Control+a");
  await pg.keyboard.insertText(code);
};
const clear = () => pg.click("#mac-dlg [data-a=clear]");

await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
// Three plates: A and C with a through cut named "Hole", B without it.
const plate = hole => `const p = mc.part ?? mc.newPart("Plate");\nconst s = p.sketch("XY");\ns.rect(0, 0, 100, 60);\np.extrude(s, 20);`
  + (hole ? `\nconst h = p.sketch("XY");\nh.circle(0, 0, 5);\np.cut(h, { end: "through", name: "Hole" });` : "");
const parts = {};
for (const [name, hole] of [["A", true], ["B", false], ["C", true]]) {
  await pg.evaluate(() => window.__sv.modeller.close());
  await type(plate(hole));
  const n = (await macState()).runs;
  await pg.click("#mac-dlg [data-a=run]");
  await until(s => s.runs > n && !s.running);
  parts[name] = await pg.evaluate(async () => [...await window.__sv.modeller.partBytes(false)]);
  await pg.evaluate(() => window.__sv.modeller.markSaved());
}
await pg.evaluate(ps => {
  window.__files = Object.fromEntries(Object.entries(ps).map(([k, v]) => [`${k}.mcadprt`, new Uint8Array(v)]));
  window.__written = [];
  window.__handle = name => ({
    kind: "file", name,
    getFile: async () => new File([window.__files[name]], name),
    requestPermission: async () => "granted",
    createWritable: async () => { const parts = []; return { write: async b => { parts.push(b); }, close: async () => { window.__files[name] = new Uint8Array(await new Blob(parts).arrayBuffer()); window.__written.push(name); } }; },
  });
  window.__pickAll = names => { window.showOpenFilePicker = async () => names.map(n => window.__handle(n)); };
}, parts);
const MACRO = `part.edit(part.feature("Extrude1"), { depth: 30 });\npart.remove(part.feature("Hole"));`;

// MA-19
await type(MACRO);
await pg.evaluate(() => window.__pickAll(["A.mcadprt", "B.mcadprt", "C.mcadprt"]));
await clear();
let b = (await macState()).batches;
await pg.click("#mac-dlg [data-a=batch]");
const s19 = await until(s => s.batches > b);
const o19 = await out();
const w19 = await pg.evaluate(() => window.__written.slice());
const img19 = await snap(pg, "run-on-files");
check("MA-19", JSON.stringify(s19.lastBatch?.items.map(i => `${i.name}:${i.outcome}`)) === JSON.stringify(["A.mcadprt:saved", "B.mcadprt:failed", "C.mcadprt:saved"])
  && JSON.stringify(w19) === JSON.stringify(["A.mcadprt", "C.mcadprt"]) && /B\.mcadprt: There is no feature "Hole"/.test(o19) && /Line 2/.test(o19)
  && /Done: 2 changed, 0 unchanged, 1 failed\. Failed: B\.mcadprt/.test(o19),
  "Run on files saves the two plates it changed in place and names the third with its error and line", { items: s19.lastBatch?.items, w19, o19 }, img19);

// MA-20: a macro that changes nothing writes no file.
await type(`log(part.name);`);
await pg.evaluate(() => { window.__written = []; window.__pickAll(["A.mcadprt", "B.mcadprt"]); });
await clear();
b = (await macState()).batches;
await pg.click("#mac-dlg [data-a=batch]");
const s20 = await until(s => s.batches > b);
const o20 = await out();
const w20 = await pg.evaluate(() => window.__written.slice());
check("MA-20", s20.lastBatch?.unchanged === 2 && w20.length === 0 && /A\.mcadprt: unchanged/.test(o20) && /Done: 0 changed, 2 unchanged, 0 failed/.test(o20),
  "A macro that changes nothing writes no file and says each one is unchanged", { o20, w20 });

// MA-21: no picker: the file input opens and the changed copy is downloaded.
const pa = `${OUT}/macros6-B.mcadprt`;
writeFileSync(pa, Buffer.from(parts.B));
await type(`part.edit(part.feature("Extrude1"), { depth: 25 });`);
await pg.evaluate(() => { delete window.showOpenFilePicker; window.showOpenFilePicker = undefined; });
await clear();
b = (await macState()).batches;
const [fc] = await Promise.all([pg.waitForEvent("filechooser", { timeout: 10000 }).catch(() => null), pg.click("#mac-dlg [data-a=batch]")]);
if (fc) await fc.setFiles(pa);
const s21 = await until(s => s.batches > b, 1200);
for (let i = 0; i < 30 && !downloads.length; i++) await pg.waitForTimeout(100);
const o21 = await out();
check("MA-21", !!fc && s21.lastBatch?.items[0]?.outcome === "downloaded" && downloads.includes("macros6-B.mcadprt") && /downloaded/.test(o21),
  "Without a file picker the file input opens and the changed file is downloaded", { chooser: !!fc, items: s21.lastBatch?.items, downloads, o21 });

// MA-22: a folder with a part, an assembly name that is not a file of ours, and a text file.
const hasFolder = await pg.evaluate(() => !!document.querySelector("#mac-dlg [data-a=bfolder]"));
await type(`part.edit(part.feature("Extrude1"), { depth: 22 });`);
await pg.evaluate(() => {
  window.__written = [];
  window.__files["notes.txt"] = new TextEncoder().encode("hi");
  const entries = ["B.mcadprt", "notes.txt"].map(n => [n, window.__handle(n)]);
  window.showDirectoryPicker = async () => ({ kind: "directory", name: "Plates", requestPermission: async () => "granted", async *entries() { for (const e of entries) yield e; }, async *values() { for (const e of entries) yield e[1]; } });
});
await clear();
b = (await macState()).batches;
await pg.click("#mac-dlg [data-a=bfolder]").catch(() => {});
const s22 = await until(s => s.batches > b, 600);
const o22 = await out();
check("MA-22", hasFolder && JSON.stringify(s22.lastBatch?.items.map(i => i.name)) === JSON.stringify(["B.mcadprt"]) && s22.lastBatch?.saved === 1,
  "Run on a folder runs on the part files in it and leaves other files out", { hasFolder, items: s22.lastBatch?.items, o22 });

// MA-23: Stop while the first of three files runs.
await type(`await new Promise(r => setTimeout(r, 1500));\npart.edit(part.feature("Extrude1"), { depth: 40 });`);
await pg.evaluate(() => { window.__written = []; window.__pickAll(["A.mcadprt", "B.mcadprt", "C.mcadprt"]); });
await clear();
b = (await macState()).batches;
await pg.click("#mac-dlg [data-a=batch]");
await until(s => s.running, 100);
await pg.click("#mac-dlg [data-a=stop]");
const s23 = await until(s => s.batches > b, 600);
const o23 = await out();
const w23 = await pg.evaluate(() => window.__written.slice());
check("MA-23", s23.lastBatch?.stopped && s23.lastBatch.items.length <= 1 && s23.lastBatch.failed === 0 && w23.length === 0 && /left as it was/.test(o23) && !/Failed:/.test(o23),
  "Stop during a run on files leaves the rest of the files alone", { items: s23.lastBatch?.items, w23, o23 });

// MA-24
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-code");
await pg.keyboard.press("Control+a");
await pg.keyboard.press("Delete");
const s24 = await pg.evaluate(() => ["batch", "bfolder"].map(a => { const e = document.querySelector(`#mac-dlg [data-a=${a}]`); return { a, off: e?.disabled, why: e?.getAttribute("aria-description") }; }));
const img24 = await snap(pg, "empty");
check("MA-24", s24.every(x => x.off && x.why), "With an empty macro both buttons are off and say why", { s24 }, img24);

await finish(browser, pg);
