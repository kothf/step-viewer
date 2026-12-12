// Save Bodies (FR-BODY-008), hands-on: a 100 × 60 × 20 block split by the Right plane into two 50 × 60 × 20 bodies
// is saved as two part files and an assembly. Expected by hand: each part 60,000 mm³, the assembly 2 fixed
// components, 120,000 mm³ in all, box −50..50 × −30..30 × 0..20. SB-1..6; `SHOTS=1` saves pictures.
import { open, snap, check, finish, idle, cmd, makeBlock } from "./lib.mjs";
import { part, rel, near, focusBox, treeRow, ok, view } from "./funclib.mjs";

const SHOTS = !!process.env.SHOTS;
const pic = async (pg, tag) => { if (SHOTS) await snap(pg, tag); };
const dlg = "#sb-dlg";

async function splitBlock(pg) {
  await makeBlock(pg);
  await cmd(pg, "Split"); await pg.waitForTimeout(600);
  await focusBox(pg, "mplane");
  await treeRow(pg, "Right");
  await ok(pg);
  await view(pg, "iso");
}
const dialog = pg => pg.evaluate(sel => {
  const d = document.querySelector(sel);
  if (!d?.open) return null;
  const v = k => { const e = d.querySelector(`[data-v=${k}]`); return e && !e.hidden ? e.textContent.trim() : ""; };
  return {
    title: d.querySelector("h2, h3")?.textContent.trim(),
    rows: [...d.querySelectorAll("tr[data-sb]")].map(r => ({ on: r.querySelector("[data-sbon]").checked, name: r.querySelector("[data-sbname]").value, text: r.textContent.trim(), bad: [...r.querySelectorAll("[data-v=sbbad]")].filter(e => !e.hidden).map(e => e.textContent).join("") })),
    asm: d.querySelector("[data-sb-a=asm]").checked, asmName: d.querySelector("[data-sb-a=asmname]").value,
    none: v("sbnone"), asmBad: v("sbasmbad"), where: v("sbwhere"), copy: v("sbcopy"), ok: d.querySelector("[data-sb-a=ok]").textContent.trim(),
    focus: document.activeElement?.getAttribute("data-sbname") ?? document.activeElement?.getAttribute("data-sb-a") ?? document.activeElement?.tagName,
  };
}, dlg);
const toasts = pg => pg.$$eval(".toast", els => els.map(e => e.textContent.trim()));

// ---- into a folder (the private file system stands in for the folder dialog)
{
  const { browser, pg } = await open("savebodies", "&asmfolder=sb-hands");
  await pg.evaluate(async () => { try { await (await navigator.storage.getDirectory()).removeEntry("sb-hands", { recursive: true }); } catch { /* none yet */ } });
  await splitBlock(pg);
  const s = await part(pg);
  await cmd(pg, "Save Bodies"); await pg.waitForTimeout(600);
  const d1 = await dialog(pg);
  await pic(pg, "SB-1-dialog");
  check("SB-1", s.bodies === 2 && d1 && d1.rows.length === 2 && d1.rows.every(r => r.on && r.name && /60/.test(r.text)) && new Set(d1.rows.map(r => r.name)).size === 2 && d1.asm && d1.ok === "Choose folder…",
    "Save Bodies lists the two bodies, ticked, with names of their own and 60 cm³ each", { bodies: s.bodies, d: d1 });

  // the same name twice, then no row ticked: the dialog stays and says why beside the field
  const n0 = d1.rows[0].name, n1 = d1.rows[1].name;
  await pg.fill(`${dlg} [data-sbname="1"]`, n0);
  await pg.click(`${dlg} [data-sb-a=ok]`); await pg.waitForTimeout(300);
  const d2 = await dialog(pg);
  await pic(pg, "SB-2-samename");
  await pg.fill(`${dlg} [data-sbname="1"]`, "Right half");
  await pg.fill(`${dlg} [data-sbname="0"]`, "Left half");
  await pg.uncheck(`${dlg} [data-sbon="0"]`); await pg.uncheck(`${dlg} [data-sbon="1"]`);
  await pg.click(`${dlg} [data-sb-a=ok]`); await pg.waitForTimeout(300);
  const d3 = await dialog(pg);
  await pic(pg, "SB-2-none");
  check("SB-2", d2 && /name/i.test(d2.rows[1].bad) && d2.focus === "1" && d3 && !!d3.none,
    "A name used twice and no row ticked keep the dialog open with the reason at the field", { same: d2?.rows[1], focus: d2?.focus, none: d3?.none, n1 });
  await pg.check(`${dlg} [data-sbon="0"]`); await pg.check(`${dlg} [data-sbon="1"]`);
  await pg.fill(`${dlg} [data-sb-a=asmname]`, "Halves");
  await pg.click(`${dlg} [data-sb-a=ok]`);
  await pg.waitForFunction(() => document.getElementById("app").classList.contains("asm"), null, { timeout: 60000 });
  await idle(pg); await pg.waitForTimeout(2500);
  const files = await pg.evaluate(async () => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("sb-hands");
    const out = [];
    for await (const [name, h] of dir.entries()) out.push({ name, size: h.kind === "file" ? (await h.getFile()).size : -1 });
    return out.sort((a, b) => a.name.localeCompare(b.name));
  });
  const ts = await toasts(pg);
  check("SB-3", files.length === 3 && files.every(f => f.size > 200) && files.map(f => f.name).join("|") === "Halves.mcadasm|Left half.mcadprt|Right half.mcadprt" && ts.some(x => /Saved 2 part files and Halves\.mcadasm/.test(x)),
    "The folder holds the two part files and the assembly, and the message says so", { files, toasts: ts });

  const a = await pg.evaluate(() => {
    const A = window.__sv.asm, v = window.__sv.viewer, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    let vol = 0;
    for (const p of v.parts ?? []) {
      vol += p.data.volume ?? 0;
      const pos = p.data.positions ?? p.data.position, m = p.group.matrixWorld.elements;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        const w = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); }
      }
    }
    return {
      name: A.doc.name, comps: A.doc.components.map(c => ({ name: c.name, fixed: !!c.fixed, at: [c.tf[3], c.tf[7], c.tf[11]] })),
      links: Object.values(A.doc.parts).map(p => p.link?.path ?? null), vols: (v.parts ?? []).map(p => Math.round(p.data.volume ?? 0)), vol, lo, hi,
      rows: [...document.querySelectorAll("#asm-tree .ft-row")].map(r => r.textContent.trim()).slice(0, 12),
    };
  });
  await view(pg, "iso"); await pg.waitForTimeout(600);
  await pic(pg, "SB-4-assembly");
  const boxOk = [-50, -30, 0].every((x, k) => near(a.lo[k], x, 0.01)) && [50, 30, 20].every((x, k) => near(a.hi[k], x, 0.01));
  check("SB-4", a.name === "Halves" && a.comps.length === 2 && a.comps.every(c => c.fixed && c.at.every(x => Math.abs(x) < 1e-9)) && a.vols.length === 2 && a.vols.every(x => rel(x, 60000, 1e-4)) && rel(a.vol, 120000, 1e-4) && boxOk && a.links.every(Boolean),
    "The assembly opens with both parts fixed where the bodies were: 60,000 mm³ each, box 100 × 60 × 20", a);
  await browser.close();
}

// ---- as one ZIP (a browser with no folder dialog)
{
  const { browser, pg } = await open("savebodies-zip");
  await pg.context().addInitScript(() => { delete window.showSaveFilePicker; delete window.showDirectoryPicker; });
  await pg.reload(); await pg.waitForFunction(() => window.__sv);
  await splitBlock(pg);
  await cmd(pg, "Save Bodies"); await pg.waitForTimeout(600);
  const d = await dialog(pg);
  await pic(pg, "SB-5-zipdialog");
  await pg.uncheck(`${dlg} [data-sb-a=asm]`); await pg.uncheck(`${dlg} [data-sbon="1"]`);
  await pg.waitForTimeout(200);
  await pic(pg, "SB-5-oneonly");
  const asmRow = await pg.evaluate(sel => { const e = document.querySelector(`${sel} [data-v=sbasmrow]`); return !e || e.hidden || getComputedStyle(e).display === "none" || e.querySelector("input").disabled; }, dlg);
  const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 60000 }), pg.click(`${dlg} [data-sb-a=ok]`)]);
  const path = await dl.path();
  const fs = await import("node:fs");
  const bytes = fs.readFileSync(path);
  // names from the ZIP's central directory (no dependency needed)
  const names = [];
  for (let i = 0; i + 46 < bytes.length; i++) if (bytes.readUInt32LE(i) === 0x02014b50) { const n = bytes.readUInt16LE(i + 28); names.push(bytes.subarray(i + 46, i + 46 + n).toString("utf8")); }
  await pg.waitForTimeout(600);
  const ts = await toasts(pg);
  const still = await part(pg);
  await pic(pg, "SB-5-after");
  check("SB-5", d && d.ok === "Download ZIP" && /ZIP/.test(d.where) && asmRow && /bodies\.zip$/.test(dl.suggestedFilename()) && names.length === 1 && /\.mcadprt$/.test(names[0]) && ts.some(x => /holds 1 part file$/.test(x) || /holds 1 part file[^s]/.test(x)),
    "Without a folder dialog one ticked body downloads as a ZIP with one part file", { ok: d?.ok, where: d?.where, asmRow, file: dl.suggestedFilename(), names, toasts: ts });
  check("SB-6", still.bodies === 2 && rel(still.v, 120000) && still.mode === "none" && !still.bad.length && !pg.errors.length,
    "The source part is unchanged and nothing failed", { bodies: still.bodies, v: still.v, errors: pg.errors.slice(-3) });
  await finish(browser, pg);
}
