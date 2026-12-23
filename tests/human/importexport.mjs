// Import and export accuracy on other people's files (QA round, December 2026; list in
// /mnt/project-files/tests/import-export-tests.md). Every file is opened through File ▸ Open, every export goes
// through File ▸ Export…, the drawing's Export menu or the section's Cut profile buttons; values are read from
// window.__sv and compared with OpenCASCADE's own numbers (tests/human/exchangeref.mjs, no app code) or with an
// independent reader (trimesh for meshes, ezdxf for DXF).
// NIST = folder of the NIST MBE PMI test models (download: see the test list); ONLY = section letters (I, S, A, E, D, P, K, U).
import { readdirSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { open, snap, idle, check, finish, openFiles, cmd, OUT, results } from "./lib.mjs";
const NIST = process.env.NIST || "/mnt/project-files/tests/import-export/nist";
const ONLY = process.env.ONLY?.split(",");
const want = k => !ONLY || ONLY.includes(k);
const T = "node_modules/occt-import-js/test/testfiles";
const DL = `${OUT}/downloads`;
mkdirSync(DL, { recursive: true });
const rel = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);

// --- reference values (cached by path, size and cut) ---
const CACHE = `${OUT}/ref-cache.json`;
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
function ref(path, cut) {
  const key = `${path}|${statSync(path).size}|${cut ?? ""}`;
  if (!(key in cache)) {
    try {
      const out = execFileSync("node", ["tests/human/exchangeref.mjs", path, ...(cut ? ["--cut", cut] : [])], { stdio: ["ignore", "pipe", "ignore"], timeout: 600000, maxBuffer: 1 << 28 }).toString();
      cache[key] = Object.values(JSON.parse(out.split("\n").find(l => l.startsWith("{"))))[0];
    } catch (e) { cache[key] = { error: String(e).slice(0, 200) }; }
    writeFileSync(CACHE, JSON.stringify(cache));
  }
  return cache[key];
}

// --- what the app shows: every part with its exact values, world centre of mass and world box ---
const kernelReady = pg => pg.waitForFunction(() => { const s = document.querySelector("#st-kernel")?.dataset.state; return !s || s === "ready" || s === "error" || s === "off"; }, null, { timeout: 600000 }).catch(() => {});
const shown = pg => pg.evaluate(() => {
  const v = window.__sv.viewer, out = [];
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  // the box of the solids (surfaces and supplemental geometry shown beside them are left out, as in the reference)
  const solid = v.parts.filter(p => p.data.volume > 0);
  for (const p of v.parts) {
    if (solid.length && !solid.includes(p)) { const d = p.data, c = v.toWorld(p, d.com); out.push({ name: d.name, v: d.volume, a: d.area, exact: !!d.exact, c: [c.x, c.y, c.z], tris: d.index.length / 3, closed: d.closed, sheet: true }); continue; }
    const d = p.data, c = v.toWorld(p, d.com), a = d.positions, m = v.placing(p).elements;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2];
      const w = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); }
    }
    out.push({ name: d.name, v: d.volume, a: d.area, exact: !!d.exact, c: [c.x, c.y, c.z], tris: d.index.length / 3, closed: d.closed });
  }
  return { parts: out, box: [...lo, ...hi], kernel: document.querySelector("#st-kernel")?.dataset.state ?? null, title: document.title, name: document.getElementById("doc-name")?.textContent ?? "" };
});
/** Pairs app parts with reference solids by volume, then compares centres; returns the worst centre error (mm). */
function pairUp(app, refs) {
  const free = refs.map((r, i) => i), pairs = [];
  for (const p of [...app].sort((a, b) => b.v - a.v)) {
    let best = -1, bd = Infinity;
    for (const i of free) { const r = refs[i], d = rel(p.v, r.v) * 1e3 + Math.hypot(...p.c.map((x, k) => x - r.c[k])) / 1e3; if (d < bd) { bd = d; best = i; } }
    if (best < 0) break;
    free.splice(free.indexOf(best), 1);
    pairs.push([p, refs[best]]);
  }
  const worstV = Math.max(0, ...pairs.map(([p, r]) => rel(p.v, r.v)));
  const worstC = Math.max(0, ...pairs.map(([p, r]) => Math.hypot(...p.c.map((x, k) => x - r.c[k]))));
  return { worstV, worstC, paired: pairs.length };
}
const size = box => Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]);
const boxErr = (a, b) => Math.max(...a.map((x, k) => Math.abs(x - b[k])));
const close = async pg => {
  for (let i = 0; i < 4; i++) {
    const n = await pg.evaluate(() => window.__sv.docs()?.tabs?.length ?? 0);
    if (!n && !(await pg.evaluate(() => window.__sv.viewer.parts.length))) break;
    await pg.keyboard.press("Escape");
    // over a drawing the File menu is the drawing bar's
    if (await pg.evaluate(() => document.getElementById("app").classList.contains("drawing"))) await pg.click('#drw [data-a="file"]');
    else await pg.click("#file-btn");
    await pg.click('#file-menu [data-f="close-all"]');
    await pg.waitForTimeout(600);
    if (await pg.isVisible("dialog[open] [data-choose]")) await pg.click("dialog[open] [data-choose]:last-child");
    // "close without saving?" for a part made here
    if (await pg.isVisible("#confirm[open]")) await pg.click('#confirm [data-a="ok"]');
    await idle(pg);
  }
};
async function openAndRead(pg, paths, label) {
  await close(pg);
  const t0 = Date.now(), e0 = pg.errors.length;
  await openFiles(pg, paths);
  const got = await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0 || document.querySelector("#doc-name")?.closest("[data-state]")?.dataset.state === "error" || [...document.querySelectorAll(".toast")].some(t => /Could not|No geometry/.test(t.textContent)), null, { timeout: 300000 }).then(() => true, () => false);
  if (got && await pg.evaluate(() => window.__sv.viewer.parts.length > 0)) await kernelReady(pg);
  await idle(pg);
  const s = await shown(pg);
  s.s = (Date.now() - t0) / 1000;
  s.errors = pg.errors.slice(e0, e0 + 3);
  s.img = await snap(pg, label.replace(/\W+/g, "_").slice(0, 60));
  return s;
}
/** Compares what the app shows with the reference of a file. Volume within vt, area within at, box within 0.2 % of the size + 0.05 mm. */
function compare(id, what, s, r, { vt = 1e-6, at = 1e-4, ct = 1e-4, count = true } = {}) {
  if (!r || r.error) { check(id, false, what, { ref: r?.error ?? "no reference" }, s.img); return; }
  const v = s.parts.reduce((a, p) => a + p.v, 0), a = s.parts.reduce((x, p) => x + p.a, 0);
  const solids = s.parts.filter(p => !p.sheet && p.v > 0);
  const pu = pairUp(solids, r.parts), L = size(r.box);
  const bErr = boxErr(s.box, r.box), bTol = 2e-3 * L + 0.05;
  const exact = s.parts.every(p => p.exact);
  const ok = rel(v, r.volume) <= vt && rel(a, r.area) <= at && bErr <= bTol && (!count || solids.length === r.solids) && pu.worstV <= Math.max(vt, 1e-6) * 10 && pu.worstC <= ct * L + 1e-6 && !s.errors.length;
  check(id, ok, what, { parts: s.parts.length, solidParts: solids.length, solids: r.solids, sheets: s.parts.length - solids.length, v, vRef: r.volume, dv: +rel(v, r.volume).toExponential(2), da: +rel(a, r.area).toExponential(2), box: +bErr.toFixed(4), boxTol: +bTol.toFixed(3), worstPartV: +pu.worstV.toExponential(2), worstCentre: +pu.worstC.toFixed(5), exact, kernel: s.kernel, s: s.s, errors: s.errors }, s.img);
}

const { browser, pg } = await open("impexp");

// I: STEP / IGES / BREP / mesh import against OpenCASCADE's own values
const occt = [
  "cax-if/as1-oc-214.stp", "cax-if/as1-tu-203.stp", "cax-if/as1_pe_203.stp", "cax-if/dm1-id-214.stp", "cax-if/dm1-oc-214.stp", "cax-if/dm1-pe-214.stp",
  "cax-if/io1-cm-214.stp", "cax-if/io1-tu-203.stp", "cax-if/sg1-c5-214.stp", "cax-if-brep/as1_pe_203.brep", "conical-surface/conical-surface.step",
  "rounded-cube/rounded-cube.step", "cube-10x10mm/Cube 10x10.stp", "cube-10x10mm/Cube 10x10.igs", "cube-units/cube-in.step", "cube-units/cube-m.step",
  "cube-units/cube-mm.step", "simple-basic-cube/cube.stp", "cube-fcstd/cube.step", "cube-fcstd/cube2.step", "cube-fcstd/cube3.step",
].map(f => `${T}/${f}`);
const nistDirs = ["pmi-step", "pmi-step/AP203 geometry only", "ctc-step", "ftc-step"].map(d => `${NIST}/${d}`).filter(existsSync);
const nist = nistDirs.flatMap(d => readdirSync(d).filter(f => /\.stp$/i.test(f)).map(f => `${d}/${f}`));
if (want("I")) for (const f of [...occt, ...nist]) {
  const tag = f.startsWith(NIST) ? f.slice(NIST.length + 1) : f.slice(T.length + 1);
  const r = ref(f);
  const s = await openAndRead(pg, [f], tag);
  // a tessellated STEP (ftc_08 -tg) has no B-rep: OCCT's reader gives no solid; the app shows the facets
  if (/-tg\.stp$/.test(f)) { check(`I-${tag}`, s.parts.length > 0 && s.parts[0].v > 0 && !s.errors.length, `${tag} (tessellated, no B-rep) opens with its facets`, { parts: s.parts.length, v: s.parts.map(p => p.v), s: s.s, errors: s.errors }, s.img); continue; }
  // IGES boxes in OCCT carry the file's tolerance: compare sizes more loosely there
  compare(`I-${tag}`, `${tag}: volume, area, box, solids and their places as OpenCASCADE reads them`, s, r, /\.igs$/.test(f) ? { at: 1e-3 } : {});
}


// --- helpers for exports ---
async function exportAs(pg, f, label = f) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="export"]');
  await pg.waitForSelector("#export-dlg[open]");
  await pg.check(`#export-dlg input[name=xf][value="${f}"]`);
  const dl = pg.waitForEvent("download", { timeout: 300000 });
  await pg.click('#export-dlg [data-a="ok"]');
  await pg.waitForTimeout(300);
  if (await pg.isVisible("#name-dlg[open]").catch(() => false)) await pg.keyboard.press("Enter");
  const d = await dl;
  const path = `${DL}/${label}-${d.suggestedFilename()}`;
  await d.saveAs(path);
  return path;
}
const py = (code, ...args) => JSON.parse(execFileSync("python3", ["-I", "-c", code, ...args], { maxBuffer: 1 << 26, timeout: 600000 }).toString());
/** An exported mesh file as trimesh reads it: bodies, volume, centre of mass, box, watertight bodies, names. */
const meshFacts = path => py(`import sys, json, trimesh, numpy as np
sc = trimesh.load(sys.argv[1], force="scene", process=False)
geoms = []
for node in sc.graph.nodes_geometry:
    T, g = sc.graph[node]
    m = sc.geometry[g].copy(); m.apply_transform(T); m.merge_vertices(); geoms.append((node, m))
bodies = []
for node, m in geoms:
    parts = m.split(only_watertight=False) if len(geoms) == 1 else [m]
    for q in parts: bodies.append((node, q))
k = 1000.0 if sys.argv[1].lower().endswith((".glb", ".gltf")) else 1.0  # glTF is in metres
V = sum(abs(m.volume) for _, m in geoms) * k ** 3
C = sum(abs(m.volume) * m.center_mass for _, m in geoms) / (sum(abs(m.volume) for _, m in geoms) or 1) * k
allv = np.vstack([q.vertices for _, q in bodies]) * k
print(json.dumps({"meshes": len(geoms), "bodies": len(bodies), "watertight": sum(1 for _, q in bodies if q.is_watertight), "v": V, "c": C.tolist(), "box": allv.min(0).tolist() + allv.max(0).tolist(), "names": sorted(n for n, _ in geoms)}))`, path);

// S: SLDPRT against the STEP of the same model and revision
const SLD = `${NIST}/ftc-ctc-sld`, sldVol = {};
if (want("S") && existsSync(SLD)) for (const f of readdirSync(SLD).filter(f => /\.sldprt$/i.test(f)).sort()) {
  const stem = f.replace(/_sw\d+\.sldprt$/i, "");
  const step = [`${NIST}/ctc-step/${stem}.stp`, `${NIST}/ftc-step/${stem}.stp`].find(existsSync);
  const r = step ? ref(step) : null;
  const s = await openAndRead(pg, [`${SLD}/${f}`], `sld-${stem}`);
  sldVol[stem] = s.parts.reduce((a, p) => a + p.v, 0);
  if (!r || r.error) { check(`S-${stem}`, false, `${f} against ${stem}.stp`, { ref: r?.error ?? "no STEP" }, s.img); continue; }
  // another CAD app wrote the STEP: same model, its own placement; sizes and volume must agree
  const v = sldVol[stem], dims = b => [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((x, y) => x - y);
  const da = dims(s.box), db = dims(r.box), dd = Math.max(...da.map((x, k) => Math.abs(x - db[k])));
  // NIST's own STEP files of one model from different exporters differ by up to 6e-4 in volume (CTC 03)
  check(`S-${stem}`, s.parts.length === r.solids && rel(v, r.volume) < 1e-3 && dd < 1e-3 * size(r.box) && !s.errors.length,
    `${f} opens as the same solid as its STEP (volume within 0.1 %, sizes within 0.1 %)`, { parts: s.parts.length, solids: r.solids, v, vRef: r.volume, dv: +rel(v, r.volume).toExponential(2), dims: da.map(x => +x.toFixed(3)), dimsRef: db.map(x => +x.toFixed(3)), exact: s.parts.every(p => p.exact), s: s.s, errors: s.errors }, s.img);
}

// A: SLDASM with its part files: every part placed (no part inside another), each the same as alone
const ASM = `${NIST}/mtc-assembly-sld`;
if (want("A") && existsSync(ASM)) {
  const files = readdirSync(ASM).filter(f => /\.sld(prt|asm)$/i.test(f)).map(f => `${ASM}/${f}`);
  const s = await openAndRead(pg, files, "sldasm");
  const step = await exportAs(pg, "step", "sldasm");
  const r = ref(step, null);
  const clash = (() => { try { return Object.values(JSON.parse(execFileSync("node", ["tests/human/exchangeref.mjs", step, "--clash"], { stdio: ["ignore", "pipe", "ignore"], timeout: 900000, maxBuffer: 1 << 26 }).toString().split("\n").find(l => l.startsWith("{"))))[0]; } catch (e) { return { error: String(e).slice(0, 200) }; } })();
  const deep = (clash.pairs ?? []).filter(p => p.common > 1e-3 * Math.min(clash.parts[p.i].v, clash.parts[p.j].v));
  const touching = new Set((clash.pairs ?? []).filter(p => p.gap < 0.05).flatMap(p => [p.i, p.j]));
  const loose = (clash.parts ?? []).map((_, i) => i).filter(i => !touching.has(i));
  check("A-sldasm-parts", s.parts.length >= 8 && !s.errors.length, "the SLDASM opens with all its parts", { parts: s.parts.length, names: s.parts.map(p => p.name), s: s.s, errors: s.errors }, s.img);
  check("A-sldasm-places", !clash.error && !deep.length && !loose.length, "no part sits inside another and every part touches one (they are where the assembly puts them)", { pairs: clash.pairs?.length, deep: deep.map(p => [s.parts[p.i]?.name, s.parts[p.j]?.name, +p.common.toFixed(3)]), loose: loose.map(i => s.parts[i]?.name), error: clash.error });
  // each part as alone (same file read through the assembly)
  const alone = {};
  for (const f of files.filter(f => /\.sldprt$/i.test(f))) { const a = await openAndRead(pg, [f], `alone-${f.split("/").pop()}`); alone[f.split("/").pop().replace(/\.sldprt$/i, "")] = a.parts.reduce((x, p) => x + p.v, 0); }
  const vols = Object.values(alone);
  const unmatched = s.parts.filter(p => !vols.some(v => rel(p.v, v) < 1e-6));
  check("A-sldasm-same", !unmatched.length && Object.values(alone).every(v => v > 0) && r && !r.error, "every assembly part has the volume of its part file opened alone", { alone, unmatched: unmatched.map(p => [p.name, p.v]) });
}

// E: exports in every format, opened again (app) and read by another program (OpenCASCADE, trimesh, Pillow, pdfinfo)
const sources = [`${T}/cax-if/as1-oc-214.stp`, `${NIST}/pmi-step/nist_ctc_01_asme1_ap242-e1.stp`, `${T}/cax-if/dm1-id-214.stp`].filter(existsSync);
if (want("E")) for (const src of sources) {
  const tag = src.split("/").pop().replace(/\.\w+$/, "");
  const r = ref(src);
  const before = await openAndRead(pg, [src], `src-${tag}`);
  const names = before.parts.map(p => p.name).sort();
  let onScreen = true;
  for (const f of ["step", "stl", "3mf", "obj", "glb", "png", "pngt", "pdf"]) {
    // the export starts from the source file on screen
    if (!onScreen) { await openAndRead(pg, [src], `src-${tag}`); onScreen = true; }
    let path;
    try { path = await exportAs(pg, f, `${tag}`); } catch (e) { check(`E-${tag}-${f}`, false, `${tag} exports as ${f}`, { error: String(e).slice(0, 200) }); continue; }
    if (f === "step") {
      const x = ref(path);
      const pu = x.parts ? pairUp(x.parts.map(p => ({ ...p, c: p.c })), r.parts) : { worstV: 1, worstC: 1 };
      check(`E-${tag}-step-occt`, x.solids === r.solids && rel(x.volume, r.volume) < 1e-9 && pu.worstC < 1e-6 * size(r.box) + 1e-6, `${tag} → STEP: OpenCASCADE reads the same solids at the same places`, { solids: [x.solids, r.solids], dv: rel(x.volume, r.volume), worstCentre: pu.worstC });
      const s = await openAndRead(pg, [path], `reopen-${tag}-step`);
      compare(`E-${tag}-step-app`, `${tag} → STEP → opened again: same as the source`, s, r);
      const n2 = s.parts.map(p => p.name).sort();
      check(`E-${tag}-step-names`, JSON.stringify(n2) === JSON.stringify(names), `${tag} → STEP keeps the part names`, { before: [...new Set(names)], after: [...new Set(n2)] });
      onScreen = false;
      continue;
    }
    if (f === "png" || f === "pngt") {
      const im = py(`import sys, json
from PIL import Image
im = Image.open(sys.argv[1]); px = im.convert("RGBA"); w, h = im.size
cols = px.getcolors(1 << 24) or []
print(json.dumps({"w": w, "h": h, "mode": im.mode, "colours": len(cols), "corner": list(px.getpixel((0, 0)))}))`, path);
      const ok = im.w >= 800 && im.h >= 400 && im.colours > 50 && (f === "png" || im.corner[3] === 0);
      check(`E-${tag}-${f}`, ok, `${tag} → ${f === "pngt" ? "PNG with a transparent background" : "PNG"}: a real picture`, im);
      continue;
    }
    if (f === "pdf") {
      let info = {};
      try { const t = execFileSync("pdfinfo", [path]).toString(); info = { pages: +(/Pages:\s+(\d+)/.exec(t)?.[1] ?? 0) }; info.text = execFileSync("pdftotext", [path, "-"]).toString().slice(0, 4000); } catch (e) { info.error = String(e).slice(0, 200); }
      check(`E-${tag}-pdf`, info.pages >= 1 && /[Vv]olume/.test(info.text ?? ""), `${tag} → PDF report opens and lists the volume`, { pages: info.pages, head: (info.text ?? "").slice(0, 200), error: info.error });
      continue;
    }
    // meshes: another reader's volume, centre and box against OpenCASCADE's (Fine quality: 0.01 mm deviation)
    let m;
    try { m = meshFacts(path); } catch (e) { m = { error: String(e).slice(0, 300) }; }
    const L = size(r.box);
    const comR = r.parts.reduce((a, p) => a.map((x, k) => x + p.v * p.c[k]), [0, 0, 0]).map(x => x / r.volume);
    const ok = !m.error && rel(m.v, r.volume) < 2e-3 && Math.hypot(...m.c.map((x, k) => x - comR[k])) < 1e-3 * L && boxErr(m.box, r.box) < 0.05 && m.watertight === m.bodies;
    check(`E-${tag}-${f}-read`, ok, `${tag} → ${f.toUpperCase()}: trimesh reads the same volume, centre and box, every body watertight`, { ...m, names: m.names?.slice(0, 6), vRef: r.volume, dv: m.v && +rel(m.v, r.volume).toExponential(2), dc: m.c && +Math.hypot(...m.c.map((x, k) => x - comR[k])).toFixed(4), box: m.box && +boxErr(m.box, r.box).toFixed(4), solids: r.solids });
    const s = await openAndRead(pg, [path], `reopen-${tag}-${f}`);
    const v = s.parts.reduce((a, p) => a + p.v, 0);
    const keepsParts = f === "stl" || s.parts.length === r.solids;
    check(`E-${tag}-${f}-app`, rel(v, r.volume) < 2e-3 && boxErr(s.box, r.box) < 0.05 && keepsParts && !s.errors.length, `${tag} → ${f.toUpperCase()} → opened again: same volume and size${f === "stl" ? "" : ", one part per solid"}`, { parts: s.parts.length, solids: r.solids, v, dv: +rel(v, r.volume).toExponential(2), box: +boxErr(s.box, r.box).toFixed(4), names: [...new Set(s.parts.map(p => p.name))].slice(0, 6), errors: s.errors }, s.img);
    onScreen = false;
  }
}

// D: a part made from an imported model, its drawing, every drawing export read by another program, both reopened
const DWGTOOLS = process.env.DWGTOOLS || "/tmp/ldwg/inst/bin";
const dxfFacts = path => py(`import sys, json
import ezdxf
from ezdxf import recover, bbox
doc, aud = recover.readfile(sys.argv[1])
msp = doc.modelspace()
kinds = {}
for e in msp: kinds[e.dxftype()] = kinds.get(e.dxftype(), 0) + 1
ext = {}
for e in msp:
    try:
        b = bbox.extents([e])
        if not b.has_data: continue
        ext.setdefault(e.dxf.layer, []).append([b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y])
    except Exception: pass
print(json.dumps({"ver": doc.dxfversion, "errors": len(aud.errors), "fixes": len(aud.fixes), "ents": len(msp), "kinds": kinds, "boxes": ext}))`, path);
const drawingClick = async (pg, x) => {
  await pg.click('#drw [data-a="export"]');
  const dl = pg.waitForEvent("download", { timeout: 300000 });
  await pg.click(`.drw-menu [data-x="${x}"]`);
  await pg.waitForTimeout(300);
  if (await pg.isVisible("#name-dlg[open]").catch(() => false)) await pg.keyboard.press("Enter");
  const d = await dl, path = `${DL}/drw-${x}-${d.suggestedFilename()}`;
  await d.saveAs(path);
  return path;
};
if (want("D")) {
  const src = `${NIST}/pmi-step/nist_ctc_01_asme1_ap242-e1.stp`, r = ref(src);
  await openAndRead(pg, [src], "drw-src");
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="part-model"]');
  await pg.waitForFunction(() => window.__sv.model?.last?.()?.props?.volume > 0, null, { timeout: 300000 }).catch(() => {});
  await idle(pg);
  const pv = await pg.evaluate(() => window.__sv.model?.last?.()?.props?.volume ?? null);
  check("D-part", pv && rel(pv, r.volume) < 1e-6, "File ▸ Make part from model gives a part of the file's volume", { v: pv, vRef: r.volume }, await snap(pg, "drw-part"));
  const prt = await (await import("./lib.mjs")).saveModel(pg, DL, "nist-ctc-01");
  await pg.click("#new-more"); await pg.click("#new-drawing");
  await pg.waitForFunction(() => window.__sv.drw?.loaded?.(), null, { timeout: 300000 }).catch(() => {});
  const at = await pg.evaluate(() => { const b = document.querySelector('#drw .drw-cmds [data-a="std3"]'); return b?.closest("[data-cpane]")?.dataset.cpane ?? null; });
  if (at) await pg.click(`#drw [data-ctab="${at}"]`);
  await pg.click('#drw .drw-cmds [data-a="std3"]');
  await pg.waitForFunction(() => window.__sv.drw.doc()?.sheets[0].views.length >= 3 && window.__sv.drw.ready(), null, { timeout: 300000 }).catch(() => {});
  await pg.waitForTimeout(1000);
  const sheet = await pg.evaluate(() => { const s = window.__sv.drw.doc().sheets[0]; return { size: s.size, scale: s.scale, portrait: !!s.portrait, views: s.views.map(v => ({ id: v.id, x: v.x, y: v.y, box: window.__sv.drw.placement(v.id)?.box })) }; });
  const sc = sheet.scale[0] / sheet.scale[1];
  const dims = [r.box[3] - r.box[0], r.box[4] - r.box[1], r.box[5] - r.box[2]];
  const pairs = [[0, 1], [0, 2], [1, 2]].map(([a, b]) => [dims[a], dims[b]].sort((x, y) => x - y).map(x => x * sc));
  const img = await snap(pg, "drw-sheet");
  check("D-views", sheet.views.length >= 3, "Standard 3 views are placed on the drawing of the imported part", { sheet: { size: sheet.size, scale: sheet.scale }, views: sheet.views.length }, img);
  const SHEET = { A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297], A4: [297, 210] }[sheet.size] ?? null;
  const W = SHEET && (sheet.portrait ? SHEET[1] : SHEET[0]), H = SHEET && (sheet.portrait ? SHEET[0] : SHEET[1]);
  const viewsIn = facts => sheet.views.map(v => {
    // the view's box is centred on its place (compose.ts viewRect)
    const hw = (v.box[2] - v.box[0]) / 2 * sc, hh = (v.box[3] - v.box[1]) / 2 * sc;
    const want = [v.x - hw, v.y - hh, v.x + hw, v.y + hh];
    const inside = (facts.boxes.VISIBLE ?? []).filter(b => b[0] >= want[0] - 2 && b[2] <= want[2] + 2 && b[1] >= want[1] - 2 && b[3] <= want[3] + 2);
    if (!inside.length) return { id: v.id, err: Infinity };
    const got = [Math.min(...inside.map(b => b[0])), Math.min(...inside.map(b => b[1])), Math.max(...inside.map(b => b[2])), Math.max(...inside.map(b => b[3]))];
    const wh = [got[2] - got[0], got[3] - got[1]].sort((x, y) => x - y);
    return { id: v.id, wh: wh.map(x => +x.toFixed(3)), err: Math.min(...pairs.map(p => Math.max(Math.abs(p[0] - wh[0]), Math.abs(p[1] - wh[1])))) };
  });
  const dxfOut = {};
  for (const x of ["dxf", "dxf2000"]) {
    const path = await drawingClick(pg, x);
    let f; try { f = dxfFacts(path); } catch (e) { f = { error: String(e).slice(0, 300) }; }
    dxfOut[x] = f;
    const vv = f.boxes ? viewsIn(f) : [];
    check(`D-${x}`, !f.error && f.errors === 0 && vv.length >= 3 && vv.every(v => v.err < 0.05), `drawing → ${x === "dxf" ? "DXF R12" : "DXF 2000"}: ezdxf reads it without errors and each view is the part's size × the sheet scale (within 0.05 mm)`, { ver: f.ver, errors: f.errors, ents: f.ents, kinds: f.kinds, views: vv, error: f.error });
  }
  {
    const path = await drawingClick(pg, "dwg");
    let rd = "", back = null;
    try {
      rd = execFileSync(`${DWGTOOLS}/dwgread`, ["-v1", path], { stdio: ["ignore", "pipe", "pipe"] }).toString();
      execFileSync(`${DWGTOOLS}/dwg2dxf`, ["-y", "-o", `${path}.dxf`, path], { stdio: "ignore" });
      back = dxfFacts(`${path}.dxf`);
    } catch (e) { rd = String(e).slice(0, 300); }
    const same = back && dxfOut.dxf2000?.kinds && ["LINE", "ARC", "CIRCLE", "TEXT", "MTEXT"].every(k => (back.kinds[k] ?? 0) === (dxfOut.dxf2000.kinds[k] ?? 0));
    const vv = back?.boxes ? viewsIn(back) : [];
    check("D-dwg", !!back && same && vv.every(v => v.err < 0.05), "drawing → DWG: LibreDWG reads it, and its entities and view sizes equal the DXF 2000's", { kinds: back?.kinds, dxf2000: dxfOut.dxf2000?.kinds, views: vv, read: rd.slice(0, 200) });
  }
  {
    const path = await drawingClick(pg, "pdf1");
    const t = execFileSync("pdfinfo", [path]).toString(), m = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(t);
    const mm = m ? [+m[1] * 25.4 / 72, +m[2] * 25.4 / 72] : null;
    check("D-pdf", mm && W && Math.abs(mm[0] - W) < 0.5 && Math.abs(mm[1] - H) < 0.5, "drawing → PDF: one page of the sheet's size", { mm, sheet: [W, H] });
  }
  {
    const path = await drawingClick(pg, "svg");
    const sv = readFileSync(path, "utf8"), w = /width="([\d.]+)mm"/.exec(sv)?.[1], h = /height="([\d.]+)mm"/.exec(sv)?.[1];
    check("D-svg", w && Math.abs(+w - W) < 0.5 && Math.abs(+h - H) < 0.5 && (sv.match(/<(path|line|polyline)/g) ?? []).length > 50, "drawing → SVG: the sheet's size in mm, with its lines", { w, h, sheet: [W, H], bytes: sv.length });
  }
  {
    const path = await drawingClick(pg, "png");
    const im = py(`import sys, json
from PIL import Image
im = Image.open(sys.argv[1]); print(json.dumps({"w": im.size[0], "h": im.size[1], "dpi": list(im.info.get("dpi", (0, 0)))}))`, path);
    const want = W && [W / 25.4 * 300, H / 25.4 * 300];
    check("D-png", want && Math.abs(im.w - want[0]) <= 2 && Math.abs(im.h - want[1]) <= 2 && Math.round(im.dpi[0]) === 300, "drawing → PNG 300 dpi: pixels = sheet mm × 300 / 25.4, dpi stored", { ...im, want });
  }
  // the drawing and the part saved, then opened again
  const drw = await (await import("./lib.mjs")).saveModel(pg, DL, "nist-ctc-01-drawing");
  await close(pg);
  await openFiles(pg, [prt]);
  await pg.waitForFunction(() => window.__sv.model?.last?.()?.props?.volume > 0, null, { timeout: 300000 }).catch(() => {});
  const pv2 = await pg.evaluate(() => window.__sv.model?.last?.()?.props?.volume ?? null);
  check("D-part-reopen", pv2 && rel(pv2, r.volume) < 1e-6, "the part made from the STEP, saved and opened again, has the same volume", { v: pv2, vRef: r.volume, file: prt.split("/").pop() }, await snap(pg, "drw-part-reopen"));
  await openFiles(pg, [drw]);
  await pg.waitForFunction(() => window.__sv.drw?.doc?.()?.sheets?.[0]?.views?.length >= 3 && window.__sv.drw.ready(), null, { timeout: 300000 }).catch(() => {});
  const n2 = await pg.evaluate(() => window.__sv.drw?.doc?.()?.sheets?.[0]?.views?.length ?? 0);
  check("D-drawing-reopen", n2 === sheet.views.length, "the drawing, saved and opened again, has its views", { views: n2, before: sheet.views.length, file: drw.split("/").pop() }, await snap(pg, "drw-reopen"));
  await pg.click('[data-a="back"]').catch(() => {});
}

// P: section cut profile → DXF / SVG / DWG, areas against OpenCASCADE's exact cut
const loopArea = path => py(`import sys, json, math
import ezdxf
from ezdxf import recover, path as P
doc, aud = recover.readfile(sys.argv[1])
pieces = []
for e in doc.modelspace():
    try: p = P.make_path(e)
    except Exception: continue
    pts = [(v.x, v.y) for v in p.flattening(0.001)]
    if len(pts) >= 2: pieces.append(pts)
tol = 1e-3
def close(a, b): return abs(a[0] - b[0]) + abs(a[1] - b[1]) < tol
closed = [q for q in pieces if len(q) > 2 and close(q[0], q[-1])]
openp = [q for q in pieces if not (len(q) > 2 and close(q[0], q[-1]))]
while openp:
    cur = openp.pop(0)
    while not (len(cur) > 2 and close(cur[0], cur[-1])):
        hit = False
        for i, q in enumerate(openp):
            if close(cur[-1], q[0]): cur = cur + q[1:]; hit = True
            elif close(cur[-1], q[-1]): cur = cur + q[::-1][1:]; hit = True
            if hit: openp.pop(i); break
        if not hit: break
    if len(cur) > 2 and close(cur[0], cur[-1]): closed.append(cur)
def area(q): return 0.5 * sum(q[i][0] * q[i - 1][1] - q[i - 1][0] * q[i][1] for i in range(len(q)))
def inside(pt, q):
    x, y = pt; c = False
    for i in range(len(q)):
        x1, y1 = q[i - 1]; x2, y2 = q[i]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1): c = not c
    return c
tot = 0
for i, q in enumerate(closed):
    m = ((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2)
    depth = sum(1 for j, o in enumerate(closed) if j != i and inside(m, o))
    tot += abs(area(q)) * (1 if depth % 2 == 0 else -1)
print(json.dumps({"pieces": len(pieces), "loops": len(closed), "area": tot, "errors": len(aud.errors)}))`, path);
if (want("P")) {
  const src = `${NIST}/pmi-step/nist_ctc_01_asme1_ap242-e1.stp`;
  for (const ax of ["x", "y", "z"]) {
    await openAndRead(pg, [src], `cut-${ax}`);
    await pg.click("#rt-section");
    await pg.click(`[data-sec="${ax}"]`);
    await pg.waitForTimeout(1500);
    const sp = await pg.evaluate(() => { const p = window.__sv.section.planes[0]; window.__sv.section.updateProfiles?.(); return { off: p.offset, area: p.result?.area ?? null, n: p.normal ? [p.normal.x, p.normal.y, p.normal.z] : null, stat: document.querySelector('#sec-list [data-k="stat"]')?.textContent }; });
    const r = ref(src, `${ax}=${sp.off}`);
    const img = await snap(pg, `cut-${ax}`);
    const got = {};
    for (const k of ["dxf", "svg", "dwg"]) {
      const dl = pg.waitForEvent("download", { timeout: 120000 });
      await pg.click(`#sec-list [data-a="${k}"]`);
      const d = await dl, path = `${DL}/cut-${ax}-${d.suggestedFilename()}`;
      await d.saveAs(path);
      got[k] = path;
    }
    const a = loopArea(got.dxf);
    let aDwg = null;
    try { execFileSync(`${DWGTOOLS}/dwg2dxf`, ["-y", "-o", `${got.dwg}.dxf`, got.dwg], { stdio: "ignore" }); aDwg = loopArea(`${got.dwg}.dxf`); } catch (e) { aDwg = { error: String(e).slice(0, 200) }; }
    const sv = readFileSync(got.svg, "utf8");
    const exact = r.cut?.area;
    check(`P-${ax}-shown`, exact && rel(sp.area, exact) < 2e-3, `section ${ax.toUpperCase()}: the cut area shown is OpenCASCADE's exact cut area (within 0.2 %, the shown one comes from the mesh)`, { shown: sp.area, exact, d: exact && +rel(sp.area, exact).toExponential(2), stat: sp.stat }, img);
    check(`P-${ax}-dxf`, exact && rel(a.area, exact) < 2e-3 && a.errors === 0, `section ${ax.toUpperCase()} → DXF: its closed loops enclose the exact cut area`, { ...a, exact, d: exact && +rel(a.area, exact).toExponential(2) });
    check(`P-${ax}-dwg`, exact && aDwg && !aDwg.error && rel(aDwg.area, exact) < 2e-3, `section ${ax.toUpperCase()} → DWG (read back by LibreDWG): the same loops`, { ...aDwg, exact });
    check(`P-${ax}-svg`, /<svg/.test(sv) && /mm"/.test(sv) && (sv.match(/<(path|circle|line|polyline)/g) ?? []).length >= 1, `section ${ax.toUpperCase()} → SVG at 1:1 mm`, { bytes: sv.length });
    if (ax === "x") got.keep = got.dxf, globalThis.cutDxf = { path: got.dxf, area: exact };
  }
}

// K: DXF into a sketch: every entity comes in; a cut profile made by the app extrudes to area × depth
async function sketchFromDxf(pg, file) {
  await close(pg);
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#mc-tools [data-c="skdxf"]')]);
  await fc.setFiles(file);
  await pg.waitForTimeout(2500);
  return pg.evaluate(() => { const s = window.__sv.model?.editor?.()?.sk; const k = {}; for (const e of s?.ents ?? []) if (!e.cons) k[e.t] = (k[e.t] || 0) + 1; return k; });
}
if (want("K")) {
  const gasket = "tests/fixtures/dxf/gasket.dxf";
  // a hand-written DXF that ezdxf refuses: its entities counted from the text
  const text = readFileSync(gasket, "utf8");
  const f = { kinds: Object.fromEntries(["LINE", "ARC", "CIRCLE", "LWPOLYLINE", "SPLINE"].map(k => [k, (text.match(new RegExp(`\\n\\s*0\\s*\\n${k}\\s*\\n`, "g")) || []).length])) };
  const k = await sketchFromDxf(pg, gasket);
  const want = (f.kinds.LINE ?? 0) + (f.kinds.ARC ?? 0) + (f.kinds.CIRCLE ?? 0) + (f.kinds.SPLINE ?? 0) + (f.kinds.LWPOLYLINE ?? 0);
  const got = (k.line ?? 0) + (k.arc ?? 0) + (k.circle ?? 0) + (k.spline ?? 0);
  check("K-gasket", got >= want && got > 0, "every LINE, ARC, CIRCLE, SPLINE and polyline of the gasket DXF comes into the sketch (a polyline gives one curve per segment)", { dxf: f.kinds, sketch: k }, await snap(pg, "k-gasket"));
  const cut = globalThis.cutDxf;
  if (cut) {
    const k2 = await sketchFromDxf(pg, cut.path);
    await pg.click('#mc-tools [data-c="extrude"]');
    await pg.waitForTimeout(1000);
    const dp = await pg.$('#mc-pm input[data-num="depth"]');
    if (dp) { await dp.fill("10"); await dp.press("Enter"); }
    await idle(pg);
    if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
    await idle(pg);
    const v = await pg.evaluate(() => window.__sv.model?.last?.()?.props?.volume ?? null);
    check("K-cutprofile", v && rel(v, cut.area * 10) < 2e-3, "the section profile DXF the app wrote comes back into a sketch and extrudes 10 mm to cut area × 10", { sketch: k2, v, want: cut.area * 10, d: v && +rel(v, cut.area * 10).toExponential(2) }, await snap(pg, "k-cut"));
  }
}
writeFileSync(`${OUT}/impexp.json`, JSON.stringify(results, null, 1));
await finish(browser, pg);
writeFileSync(`${OUT}/impexp.json`, JSON.stringify(results, null, 1));
