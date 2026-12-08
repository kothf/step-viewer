// DWG export by hand (FRS-mechanisms DW1, AT-DW1-5): a drawing of a block with three views, two dimensions and a
// Russian note, in the Russian UI (so the title block is Russian); Export names DWG, a .dwg and the DXF 2000 of the
// same sheet are downloaded, and when LibreDWG's tools and ezdxf are on this machine (DWGTOOLS = their folder; offline
// only, never shipped) the DWG is read back and compared with the DXF by bench/dwgcheck.py.
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { open, snap, check, finish, makeBlock, OUT } from "./lib.mjs";
const { browser, pg } = await open("dwg");
const files = {};
pg.on("download", async d => { const p = await d.path().catch(() => null); if (p) files[d.suggestedFilename()] = readFileSync(p); });
await makeBlock(pg, 100, 60, 20);
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") { await pg.click("#lang-btn"); await pg.waitForTimeout(300); }
await pg.click("#new-more");
await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
await pg.click('#drw [data-ctab="layout"]').catch(() => {});
await pg.click('#drw .drw-cmds [data-a="std3"]');
await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 120000 });
const pl = await pg.evaluate(() => { const v = window.__sv.drw.doc().sheets[0].views[0], p = window.__sv.drw.placement(v.id); return { x: p.x, y: p.y, s: p.s }; });
const sp = (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]);
const hw = 50 * pl.s, hh = 10 * pl.s;
await pg.click('#drw [data-ctab="annot"]');
for (const [edge, place] of [[[pl.x + hw * 0.4, pl.y + hh], [pl.x, pl.y + hh + 12]], [[pl.x - hw, pl.y], [pl.x - hw - 12, pl.y]]]) {
  await pg.click('#drw .drw-cmds [data-a="dim"]');
  await pg.mouse.click(...(await sp(...edge)));
  await pg.waitForTimeout(250);
  await pg.mouse.click(...(await sp(...place)));
  await pg.waitForTimeout(400);
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(200);
}
await pg.click('#drw .drw-cmds [data-an="note"]').catch(async () => { await pg.click('#drw .drw-cmds [data-a="note"]'); });
await pg.mouse.click(...(await sp(pl.x + 70, pl.y + 40)));
await pg.waitForTimeout(400);
await pg.keyboard.type("Острые кромки притупить");
await pg.keyboard.press("Escape");
await pg.keyboard.press("Escape");
await pg.waitForTimeout(500);
const dims = await pg.evaluate(() => (window.__sv.drw.doc().sheets[0].annots ?? []).filter(a => a.t === "dim").length);

// DW-1: the Export menu names DWG, in Russian, beside the DXF entries.
await pg.click('#drw [data-a="export"]');
await pg.waitForTimeout(200);
const items = await pg.$$eval('#drw .drw-menu:not([hidden]) [data-x]', els => els.map(e => ({ x: e.dataset.x, text: e.textContent.trim() })));
const img1 = await snap(pg, "export-menu");
const dwgItem = items.find(i => i.x === "dwg");
const english = items.filter(i => /\b(this sheet|all sheets|Print)\b/i.test(i.text));
check("DW-1", !!dwgItem && /^DWG \(.*лист\)$/.test(dwgItem.text) && items.findIndex(i => i.x === "dwg") === items.findIndex(i => i.x === "dxf2000") + 1 && !english.length && dims === 2,
  "Export lists DWG (this sheet) right after DXF 2000, in Russian, with no English left in the menu", { items, dims }, img1);

// DW-2: choosing it downloads a .dwg and says so.
await pg.click('#drw .drw-menu:not([hidden]) [data-x="dwg"]');
await pg.waitForFunction(() => [...document.querySelectorAll(".toast")].some(e => /\.dwg/.test(e.textContent)), null, { timeout: 30000 }).catch(() => {});
const toastText = await pg.$$eval(".toast", els => els.map(e => e.textContent.trim()));
await pg.waitForTimeout(500);
const dwgName = Object.keys(files).find(n => n.endsWith(".dwg"));
const dwg = dwgName ? files[dwgName] : null;
const img2 = await snap(pg, "saved");
check("DW-2", !!dwg && dwg.length > 4000 && Buffer.from(dwg.subarray(0, 6)).toString() === "AC1015" && toastText.some(s => s.includes(dwgName ?? "?")) && await pg.evaluate(() => !document.querySelector("#drw .drw-menu:not([hidden])")),
  "a .dwg file of the R2000 format is downloaded, a message names it, and the menu has closed", { dwgName, bytes: dwg?.length, toastText }, img2);

// DW-3: the DXF 2000 of the same sheet, then the offline comparison through an independent reader.
await pg.click('#drw [data-a="export"]');
await pg.click('#drw .drw-menu:not([hidden]) [data-x="dxf2000"]');
await pg.waitForTimeout(1500);
const dxfName = Object.keys(files).find(n => n.endsWith(".dxf"));
const prims = await pg.evaluate(() => { const c = {}; for (const p of window.__sv.drw.prims()) c[p.t] = (c[p.t] ?? 0) + 1; return c; });
const dir = `${OUT}/dwg-files`;
mkdirSync(dir, { recursive: true });
let cmp = { skipped: "no .dwg or .dxf" };
if (dwg && dxfName) {
  writeFileSync(`${dir}/s.dwg`, dwg);
  writeFileSync(`${dir}/s.dxf`, files[dxfName]);
  const tools = process.env.DWGTOOLS;
  if (tools && existsSync(`${tools}/dwgread`)) {
    const r = spawnSync("python3", ["-I", new URL("../../bench/dwgcheck.py", import.meta.url).pathname, dir], { encoding: "utf8", env: { ...process.env, DWGTOOLS: tools } });
    cmp = { status: r.status, out: (r.stdout + r.stderr).trim().split("\n") };
    const read = spawnSync(`${tools}/dwgread`, ["-v3", `${dir}/s.dwg`], { encoding: "utf8", maxBuffer: 1 << 28 });
    const text = (read.stdout + read.stderr).replace(/\\\\U\+|\\U\+/g, "\\U+").replace(/\\U\+([0-9A-Fa-f]{4})/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
    cmp.note = text.includes("Острые кромки притупить");
    cmp.russianTitle = /[А-Яа-я]{4,}/.test(text.replace("Острые кромки притупить", ""));
  } else cmp = { skipped: "set DWGTOOLS to the folder with LibreDWG's dwgread and dwg2dxf to compare" };
}
check("DW-3", !!dxfName && (cmp.skipped ? true : cmp.status === 0 && cmp.note && cmp.russianTitle),
  cmp.skipped ? `the DXF 2000 of the sheet is saved beside the DWG (comparison skipped: ${cmp.skipped})` : "an independent reader reads the DWG with no error; its entities, layers, colours and line types equal the DXF 2000 export's; the Russian note and title block read back",
  { prims, cmp });

// DW-4 (DW2, FR-DWG-012): a second sheet with a Russian name, then DWG (all sheets) from the first sheet: one file,
// a layout per sheet under the sheets' names, the first sheet's entities in its layout and in model space.
await pg.click('#drw .drw-addsheet');
await pg.waitForTimeout(600);
await pg.click('#drw [data-ptab="props"]').catch(() => {});
const nameBox = await pg.$('#drw .drw-props input[data-s="name"]');
if (nameBox) { await nameBox.fill("Развёртка"); await nameBox.press("Enter"); await pg.waitForTimeout(400); }
await pg.click('#drw .drw-tablist [data-sheet="0"]');
await pg.waitForTimeout(600);
const tabs = await pg.$$eval('#drw .drw-tablist [role=tab]', els => els.map(e => e.textContent.trim()));
await pg.click('#drw [data-a="export"]');
await pg.waitForTimeout(200);
const items2 = await pg.$$eval('#drw .drw-menu:not([hidden]) [data-x]', els => els.map(e => ({ x: e.dataset.x, text: e.textContent.trim() })));
const img4 = await snap(pg, "export-menu-all");
const before = new Set(Object.keys(files));
await pg.click('#drw .drw-menu:not([hidden]) [data-x="dwgall"]');
await pg.waitForFunction(() => [...document.querySelectorAll(".toast")].filter(e => /\.dwg/.test(e.textContent)).length > 0, null, { timeout: 30000 }).catch(() => {});
await pg.waitForTimeout(800);
const allName = Object.keys(files).find(n => n.endsWith(".dwg") && !before.has(n));
const all = allName ? files[allName] : null;
let lay = { skipped: "set DWGTOOLS to read the layouts back" };
if (all) {
  writeFileSync(`${dir}/all.dwg`, all);
  const tools = process.env.DWGTOOLS;
  if (tools && existsSync(`${tools}/dwg2dxf`)) {
    spawnSync(`${tools}/dwg2dxf`, ["-y", "-o", `${dir}/all.back.dxf`, `${dir}/all.dwg`], { encoding: "utf8" });
    const py = `import ezdxf,re,json,sys
from ezdxf import recover
p=sys.argv[1]
try: d=ezdxf.readfile(p)
except Exception: d=recover.readfile(p)[0]
dec=lambda s: re.sub(r"\\\\U\\+([0-9A-Fa-f]{4})", lambda m: chr(int(m.group(1),16)), s)
ls=sorted((l for l in d.layouts if l.name!="Model"), key=lambda l: l.dxf.taborder)
print(json.dumps({"names":[dec(l.name) for l in ls],"counts":[len(list(l)) for l in ls],"model":len(list(d.modelspace())),"audit":len(d.audit().errors)}))`;
    const r = spawnSync("python3", ["-I", "-c", py, `${dir}/all.back.dxf`], { encoding: "utf8" });
    try { lay = JSON.parse(r.stdout); } catch { lay = { error: (r.stdout + r.stderr).slice(0, 400) }; }
  }
}
const allItem = items2.find(i => i.x === "dwgall");
check("DW-4", !!all && Buffer.from(all.subarray(0, 6)).toString() === "AC1015" && allName !== dwgName && !!allItem && /^DWG \(.*лист.*\)$/.test(allItem.text) && allItem.text !== dwgItem?.text
  && items2.findIndex(i => i.x === "dwgall") === items2.findIndex(i => i.x === "dwg") + 1 && tabs.length === 2 && tabs[1] === "Развёртка"
  && (lay.skipped ? true : lay.names?.length === 2 && lay.names[0] === tabs[0] && lay.names[1] === "Развёртка" && lay.counts[0] > 20 && lay.counts[0] === lay.model && lay.counts[1] > 0 && lay.audit === 0),
  lay.skipped ? `DWG (all sheets) saves one file for both sheets (layouts not read back: ${lay.skipped})` : "DWG (all sheets) saves one file: a layout per sheet under the sheets' names (the Russian one too), the first sheet's entities in its layout and in model space, the second sheet's frame in its own",
  { tabs, allName, bytes: all?.length, item: allItem, lay }, img4);
await finish(browser, pg);
