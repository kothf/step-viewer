// File exchange (December test round, item 5): files of older releases, STEP/IGES/BREP/STL samples, round trips
// through STEP, STL, 3MF and OBJ, SLDPRT/SLDASM, DXF into a sketch and drawing DXF checked by ezdxf.
// OLD = folder of files made by tests/human/oldfiles.mjs (block-<version>.mcadprt/.mcaddrw, a 100 × 60 × 20 block
// with a Ø 16 hole through it); ONLY = row keys.
import { readdirSync, mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { open, snap, idle, check, finish, openFiles as openFiles0, cmd, OUT } from "./lib.mjs";
const OLD = process.env.OLD || "/mnt/project-files/test-round-dec/exchange/old";
const ONLY = process.env.ONLY?.split(",");
const want = k => !ONLY || ONLY.includes(k);
const T = "node_modules/occt-import-js/test/testfiles";
const DL = `${OUT}/downloads`;
mkdirSync(DL, { recursive: true });
const BLOCK = 100 * 60 * 20 - Math.PI * 64 * 20;
const near = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= tol * Math.abs(b);

const volumeOf = pg => pg.evaluate(() => window.__sv.viewer.parts.filter(p => p.group.visible !== false).reduce((a, p) => a + (p.data.volume || 0), 0));
const boxOf = pg => pg.evaluate(() => { let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of window.__sv.viewer.parts) { const a = p.data.positions; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[i + k]); hi[k] = Math.max(hi[k], a[i + k]); } } return hi.map((h, k) => +(h - lo[k]).toFixed(3)); });
const partVolume = pg => pg.evaluate(() => window.__sv.model?.last?.()?.props?.volume ?? null);
async function exportAs(pg, f) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="export"]');
  await pg.waitForSelector("#export-dlg[open]");
  await pg.check(`#export-dlg input[name=xf][value="${f}"]`);
  const dl = pg.waitForEvent("download", { timeout: 120000 });
  await pg.click('#export-dlg [data-a="ok"]');
  if (await pg.isVisible("#name-dlg[open]").catch(() => false)) await pg.keyboard.press("Enter");
  const d = await dl;
  const path = `${DL}/${d.suggestedFilename()}`;
  await d.saveAs(path);
  return path;
}
async function openFiles(pg, paths) {
  try { await openFiles0(pg, paths); }
  catch (e) {
    console.log("open failed", await pg.evaluate(() => ({ dialogs: [...document.querySelectorAll("dialog[open]")].map(d => d.id), app: document.getElementById("app").className, menu: !!document.querySelector("#file-menu")?.offsetParent })), await snap(pg, "openfail"));
    throw e;
  }
}
const close = async pg => {
  for (let i = 0; i < 4; i++) {
    const open = await pg.evaluate(() => window.__sv.docs()?.tabs?.length ?? 0);
    if (!open) break;
    await pg.keyboard.press("Escape");
    await pg.click("#file-btn");
    await pg.click('#file-menu [data-f="close-all"]');
    await pg.waitForTimeout(800);
    if (await pg.isVisible("dialog[open] [data-choose]")) await pg.click("dialog[open] [data-choose]:last-child");
    await idle(pg);
  }
};

const { browser, pg } = await open("exchange");

// X1/X2: parts and drawings saved by older releases
if (want("old")) for (const f of readdirSync(OLD).filter(f => f.endsWith(".mcadprt")).sort()) {
  const ver = f.match(/block-(.*)\.mcadprt/)?.[1] ?? f;
  await close(pg);
  const t0 = Date.now();
  await openFiles(pg, [`${OLD}/${f}`]);
  await pg.waitForFunction(() => window.__sv.model?.last?.()?.props?.volume > 0, null, { timeout: 60000 }).catch(() => {});
  const v = await partVolume(pg);
  const st = await pg.evaluate(() => ({ feats: [...document.querySelectorAll("#mc-tree .ft-row")].map(r => r.textContent.trim()).filter(Boolean).length, bad: [...document.querySelectorAll("#mc-tree .ft-row.err, #mc-tree .ft-row.bad")].length }));
  check(`X1-${ver}`, near(v, BLOCK, 1e-4) && !st.bad, `a part saved by ${ver} opens and rebuilds to the same volume`, { v, want: BLOCK, ...st, s: (Date.now() - t0) / 1000 }, await snap(pg, `old-${ver}`));
  const drw = f.replace(".mcadprt", ".mcaddrw");
  if (readdirSync(OLD).includes(drw)) {
    await openFiles(pg, [`${OLD}/${drw}`]);
    await pg.waitForFunction(() => document.querySelectorAll(".drw-view:not(.drw-preview)").length >= 3, null, { timeout: 90000 }).catch(() => {});
    await pg.waitForTimeout(1500);
    const views = await pg.evaluate(() => ({ n: document.querySelectorAll(".drw-view:not(.drw-preview)").length, lines: document.querySelectorAll(".drw-view path, .drw-view line").length, open: document.getElementById("app").classList.contains("drawing") }));
    check(`X2-${ver}`, views.open && views.n >= 3 && views.lines > 10, `a drawing saved by ${ver} opens with its views drawn`, views, await snap(pg, `oldrw-${ver}`));
    // X8: drawing DXF, R12 and 2000, read back by ezdxf
    if (want("dxfout") && ver === readdirSync(OLD).filter(x => x.endsWith(".mcaddrw")).map(x => x.match(/block-(.*)\.mcaddrw/)?.[1]).sort().at(-1)) {
      for (const x of ["dxf", "dxf2000"]) {
        await pg.click('#drawing [data-a="export"], .drw-dd [data-a="export"]');
        const dl = pg.waitForEvent("download", { timeout: 60000 });
        await pg.click(`.drw-menu [data-x="${x}"]`);
        const d = await dl, path = `${DL}/${x}-${d.suggestedFilename()}`;
        await d.saveAs(path);
        let audit;
        try { audit = JSON.parse(execFileSync("python3", ["-I", "-c", `import sys,json,ezdxf
from ezdxf import recover
doc, aud = recover.readfile(sys.argv[1])
msp = doc.modelspace()
print(json.dumps({"ver": doc.dxfversion, "errors": len(aud.errors), "fixes": len(aud.fixes), "ents": len(msp), "kinds": sorted({e.dxftype() for e in msp})}))`, path]).toString()); }
        catch (e) { audit = { fail: String(e).slice(0, 300) }; }
        check(`X8-${x}`, audit && !audit.fail && audit.errors === 0 && audit.ents > 20, `drawing exported as ${x === "dxf" ? "DXF R12" : "DXF 2000"} reads in ezdxf without errors`, audit);
      }
    }
    await pg.click('[data-a="back"]').catch(() => {});
    await idle(pg);
  }
}

// X3: STEP, IGES, BREP and STL samples from other systems
if (want("samples")) {
  const files = [
    ["cax-if/as1-oc-214.stp"], ["cax-if/as1-tu-203.stp"], ["cax-if/as1_pe_203.stp"], ["cax-if/dm1-id-214.stp"], ["cax-if/io1-cm-214.stp"], ["cax-if/sg1-c5-214.stp"],
    ["conical-surface/conical-surface.step"], ["rounded-cube/rounded-cube.step"], ["cube-10x10mm/Cube 10x10.igs", 1000], ["cube-10x10mm/Cube 10x10.stl", 1000],
    ["cax-if-brep/as1_pe_203.brep"], ["cube-units/cube-mm.step"], ["cube-units/cube-m.step"], ["cube-units/cube-in.step"],
  ];
  const sizes = {};
  for (const [f, vol] of files) {
    await close(pg);
    const t0 = Date.now(), e0 = pg.errors.length;
    await openFiles(pg, [`${T}/${f}`]);
    await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 60000 }).catch(() => {});
    await idle(pg);
    const v = await volumeOf(pg), n = await pg.evaluate(() => window.__sv.viewer.parts.length), box = await boxOf(pg);
    if (f.startsWith("cube-units")) sizes[f] = box;
    const ok = n > 0 && v > 0 && pg.errors.length === e0 && (!vol || near(v, vol, 0.01));
    check(`X3-${f.split("/")[1]}`, ok, `${f.split("/")[1]} opens`, { parts: n, v: +v.toFixed(3), box, s: (Date.now() - t0) / 1000, errors: pg.errors.slice(e0, e0 + 3) }, await snap(pg, `sample-${f.split("/")[1].replace(/\W+/g, "_")}`));
  }
  const s = Object.values(sizes).map(b => Math.max(...(Array.isArray(b) ? b : [0])));
  check("X4-units", s.length === 3 && s.every(x => near(x, s[0], 1e-3)), "the same cube in mm, m and inch files opens at one size (units read)", sizes);
}

// X5: round trips of the old part through STEP, STL, 3MF and OBJ
if (want("roundtrip")) {
  const f = readdirSync(OLD).filter(f => f.endsWith(".mcadprt")).sort().at(-1);
  for (const x of ["step", "stl", "3mf", "obj"]) {
    await close(pg);
    await openFiles(pg, [`${OLD}/${f}`]);
    await pg.waitForFunction(() => window.__sv.model?.last?.()?.props?.volume > 0, null, { timeout: 60000 }).catch(() => {});
    let path, v = NaN, n = 0;
    try {
      path = await exportAs(pg, x);
      await close(pg);
      await openFiles(pg, [path]);
      await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 60000 }).catch(() => {});
      await idle(pg);
      v = await volumeOf(pg); n = await pg.evaluate(() => window.__sv.viewer.parts.length);
    } catch (e) { pg.errors.push(String(e).slice(0, 200)); }
    const tol = x === "step" ? 1e-5 : 2e-3;
    check(`X5-${x}`, n === 1 && near(v, BLOCK, tol), `the part exported as ${x.toUpperCase()} opens again with the same volume (within ${tol * 100} %)`, { path, v, want: BLOCK, parts: n }, await snap(pg, `trip-${x}`));
  }
}

// X6: SLDPRT and SLDASM
// an assembly opens together with its part files (lid.SLDPRT is missing on purpose: a warning names it)
if (want("sw")) for (const [f, more] of [["block.SLDPRT", []], ["pair.SLDASM", ["block.SLDPRT"]]]) {
  await close(pg);
  const e0 = pg.errors.length;
  await openFiles(pg, [f, ...more].map(x => `tests/fixtures/sld/${x}`));
  await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 60000 }).catch(() => {});
  await idle(pg);
  const v = await volumeOf(pg), n = await pg.evaluate(() => window.__sv.viewer.parts.length);
  check(`X6-${f}`, n > 0 && v > 0 && pg.errors.length === e0, `${f} opens`, { parts: n, v, box: await boxOf(pg) }, await snap(pg, `sw-${f}`));
}

// X7: DXF into a sketch
if (want("dxfin")) {
  await close(pg);
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#mc-tools [data-c="skdxf"]')]);
  await fc.setFiles("tests/fixtures/dxf/gasket.dxf");
  await pg.waitForTimeout(2000);
  const sk = await pg.evaluate(() => { const s = window.__sv.model?.editor?.()?.sk; return s ? { ents: s.ents?.length, kinds: [...new Set(s.ents?.map(e => e.t))] } : null; });
  const dxf = readFileSync("tests/fixtures/dxf/gasket.dxf", "utf8");
  const counts = ["LINE", "ARC", "CIRCLE", "LWPOLYLINE", "SPLINE"].map(k => [k, (dxf.match(new RegExp(`\\n\\s*0\\s*\\n${k}\\s*\\n`, "g")) || []).length]);
  check("X7-dxfin", sk && sk.ents > 0, "a DXF drawing comes into a sketch", { sk, dxf: Object.fromEntries(counts) }, await snap(pg, "dxfin"));
  if (await pg.isVisible('#mc-tools [data-c="extrude"]')) {
    await pg.click('#mc-tools [data-c="extrude"]');
    await pg.waitForTimeout(1000);
    await idle(pg);
    if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
    await idle(pg);
    const v = await partVolume(pg);
    check("X7-extrude", v > 0, "the imported gasket outline extrudes", { v }, await snap(pg, "dxfin-extrude"));
  }
}

await finish(browser, pg);
const { writeFileSync } = await import("node:fs");
const { results } = await import("./lib.mjs");
writeFileSync(`${OUT}/exchange.json`, JSON.stringify(results, null, 1));
