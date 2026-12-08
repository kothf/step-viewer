// DWG beside DXF by hand (FRS-mechanisms DW2, FR-DWG-011): a bent sheet metal part; its flat pattern is saved as
// DWG from the Sheet Metal tab and from the Flat-Pattern panel, and a section's cut profile as DWG from the Section
// page, in the Russian UI. With LibreDWG's tools and ezdxf on this machine (DWGTOOLS; offline only, never shipped)
// the files are read back: outline and bend line on their layers, the cut profile's lines.
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, OUT } from "./lib.mjs";
import { ok, blank, num, sketchOn, rect, look, editRow } from "./smwlib.mjs";
const { browser, pg } = await open("dwg2");
const files = {};
pg.on("download", async d => { const p = await d.path().catch(() => null); if (p) files[d.suggestedFilename()] = readFileSync(p); });
const dir = `${OUT}/dwg-files`;
mkdirSync(dir, { recursive: true });
const tools = process.env.DWGTOOLS;
const readBack = name => {
  if (!tools || !existsSync(`${tools}/dwg2dxf`)) return { skipped: "set DWGTOOLS to read the file back" };
  const rd = spawnSync(`${tools}/dwgread`, ["-v1", `${dir}/${name}.dwg`], { encoding: "utf8" });
  spawnSync(`${tools}/dwg2dxf`, ["-y", "-o", `${dir}/${name}.back.dxf`, `${dir}/${name}.dwg`], { encoding: "utf8" });
  const py = `import ezdxf,json,sys
from ezdxf import recover
p=sys.argv[1]
try: d=ezdxf.readfile(p)
except Exception: d=recover.readfile(p)[0]
k={}
for e in d.modelspace():
    n=e.dxftype()+" "+e.dxf.layer; k[n]=k.get(n,0)+1
print(json.dumps({"kinds":k,"audit":len(d.audit().errors)}))`;
  const r = spawnSync("python3", ["-I", "-c", py, `${dir}/${name}.back.dxf`], { encoding: "utf8" });
  try { return { ...JSON.parse(r.stdout), read: rd.status }; } catch { return { error: (r.stdout + r.stderr).slice(0, 400) }; }
};
const got = async (suffix, act) => {
  for (const n of Object.keys(files)) if (n.endsWith(suffix)) delete files[n];
  const before = new Set(Object.keys(files));
  await act();
  for (let i = 0; i < 40 && !Object.keys(files).some(n => n.endsWith(suffix) && !before.has(n)); i++) await pg.waitForTimeout(250);
  const n = Object.keys(files).find(x => x.endsWith(suffix) && !before.has(x));
  return n ? { name: n, bytes: files[n] } : null;
};
const toasts = () => pg.$$eval(".toast", els => els.map(e => e.textContent.trim()));
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);

// A 120 × 80 × 2 plate with one edge flange.
await pg.click("#new-part"); await idle(pg);
await sketchOn(pg, "Top (XY)");
await rect(pg, [-60, -40, 0], [60, 40, 0]);
await ok(pg);
await blank(pg);
await cmd(pg, "Base Flange/Tab");
await pg.waitForTimeout(500);
await num(pg, "thickness", 2);
await num(pg, "radius", 2);
await ok(pg);
await blank(pg);
await look(pg, [0.35, -1, 0.7]);
await cmd(pg, "Edge Flange");
await pg.waitForTimeout(500);
await clickAt(pg, await P(0, -40, 2)); await idle(pg);
await num(pg, "length", 25);
await ok(pg);
await blank(pg);
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") { await pg.click("#lang-btn"); await pg.waitForTimeout(400); }

// DX-1: the Sheet Metal tab has Flat pattern DWG beside Flat pattern DXF, named in Russian; it saves a .dwg.
await pg.click('#cm [data-cm-tab="sheetmetal"]').catch(() => {});
await pg.waitForTimeout(300);
const bar = await pg.$$eval('#mc-tools [data-c="smdxf"], #mc-tools [data-c="smdwg"]', els => els.map(e => ({ c: e.dataset.c, text: e.textContent.trim(), tip: e.title || e.dataset.tipTitle || "", w: e.getBoundingClientRect().width })));
const img1 = await snap(pg, "sm-bar");
const f1 = await got("-flat.dwg", () => pg.click('#mc-tools [data-c="smdwg"]'));
const t1 = await toasts();
let r1 = { skipped: "no file" };
if (f1) { writeFileSync(`${dir}/flat.dwg`, f1.bytes); r1 = readBack("flat"); }
check("DX-1", bar.length === 2 && bar[0].c === "smdxf" && bar[1].c === "smdwg" && /DWG/.test(bar[1].text) && /[а-я]/i.test(bar[1].text) && bar[1].w > 0
  && !!f1 && Buffer.from(f1.bytes.subarray(0, 6)).toString() === "AC1015" && t1.some(s => /DWG/.test(s) && /[а-я]/i.test(s))
  && (r1.skipped ? true : r1.read === 0 && r1.audit === 0 && r1.kinds["LINE BEND_UP"] + (r1.kinds["LINE BEND_DOWN"] ?? 0) >= 1 || (!r1.skipped && r1.read === 0 && r1.audit === 0 && Object.keys(r1.kinds).some(k => /BEND/.test(k)) && Object.keys(r1.kinds).some(k => /OUTLINE/.test(k)))),
  "the Sheet Metal tab offers the flat pattern as DWG right after DXF, in Russian; the file holds the outline and the bend line on their own layers", { bar, file: f1?.name, bytes: f1?.bytes.length, toasts: t1, read: r1 }, img1);

// DX-2: the Flat-Pattern feature's panel has both buttons side by side; DWG saves the same drawing.
await blank(pg);
await pg.click('#mc-tools [data-c="smflat"]'); await idle(pg);
await pg.click('#t-features').catch(() => {});
let panel = [];
try {
  await editRow(pg, "Развёртка", true);
  await pg.waitForTimeout(500);
  panel = await pg.$$eval('#mc-pm [data-sm="dxf"], #mc-pm [data-sm="dwg"]', els => els.map(e => { const b = e.getBoundingClientRect(); return { k: e.dataset.sm, text: e.textContent.trim(), y: Math.round(b.top), h: Math.round(b.height), w: Math.round(b.width) }; }));
} catch (e) { panel = [{ error: String(e).slice(0, 200) }]; }
const img2 = await snap(pg, "flat-panel");
const f2 = panel.length === 2 ? await got("-flat.dwg", () => pg.click('#mc-pm [data-sm="dwg"]')) : null;
check("DX-2", panel.length === 2 && panel[0].k === "dxf" && panel[1].k === "dwg" && Math.abs(panel[0].y - panel[1].y) <= 2 && panel[0].h === panel[1].h && panel[1].h >= 24 && !!f2 && f2.bytes.length === f1?.bytes.length,
  "the Flat-Pattern panel shows Export DXF and Export DWG side by side, the same height; DWG saves the same drawing as the tab's command", { panel, file: f2?.name, bytes: f2?.bytes.length }, img2);
if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel");
await idle(pg);
await blank(pg);
await pg.click('#cm [data-cm-tab="sheetmetal"]').catch(() => {});
await pg.click('#mc-tools [data-c="smflat"]'); await idle(pg);

// DX-3: a section along Y; the Cut profile row has DXF, DWG, SVG; DWG saves the cut curves.
await pg.click('#cm [data-cm-tab="evaluate"]').catch(() => {});
await pg.click('#t-section').catch(() => {});
await pg.waitForTimeout(300);
await pg.$eval('[data-sec="x"]', el => el.click());
await pg.waitForTimeout(800);
const row = await pg.$$eval('#sec-list .ctl [data-a="dxf"], #sec-list .ctl [data-a="dwg"], #sec-list .ctl [data-a="svg"]', els => els.map(e => { const b = e.getBoundingClientRect(); return { a: e.dataset.a, text: e.textContent.trim(), tip: e.title, y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }));
const img3 = await snap(pg, "section-row");
const f3 = await got(".dwg", () => pg.$eval('#sec-list [data-a="dwg"]', el => el.click()));
let r3 = { skipped: "no file" };
if (f3) { writeFileSync(`${dir}/profile.dwg`, f3.bytes); r3 = readBack("profile"); }
const n3 = r3.kinds ? Object.values(r3.kinds).reduce((a, b) => a + b, 0) : 0;
check("DX-3", row.map(r => r.a).join() === "dxf,dwg,svg" && new Set(row.map(r => r.y)).size === 1 && /[а-я]/i.test(row[1].tip) && !!f3 && Buffer.from(f3.bytes.subarray(0, 6)).toString() === "AC1015"
  && (r3.skipped ? true : r3.read === 0 && r3.audit === 0 && n3 >= 6),
  "the section's Cut profile row offers DXF, DWG and SVG on one line with a Russian tip; the DWG holds the cut curves of the bent sheet", { row, file: f3?.name, bytes: f3?.bytes.length, read: r3 }, img3);
await finish(browser, pg);
