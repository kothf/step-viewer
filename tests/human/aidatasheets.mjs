// Part from a drawing on 50 real manufacturer drawings (docs/ai-tests.md, DS-01..DS-50): TI and onsemi package outlines,
// Hammond enclosures, Same Sky fans, jacks and a buzzer, an Omron relay. Each one-page sheet is read by the model, hole
// centres come from the drawing's own lines (Find holes) or the model, never typed unless the part cannot be built
// without them; the part is built and its box, hole sizes and hole spacing are compared with the sheet's own limits.
// Needs OPENROUTER_API_KEY (typed into Settings, never written anywhere) and DS = folder of the sheets
// (default /mnt/project-files/ai-tests/datasheets2; the vendors' files are never committed). ONLY = ids. MODEL overrides.
import { readFileSync } from "node:fs";
import { open, snap, check, finish, idle } from "./lib.mjs";

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.log("OPENROUTER_API_KEY is not set: nothing to run"); process.exit(2); }
const MODEL = process.env.MODEL || "deepseek/deepseek-v4.1-flash-1214";
const DS = process.env.DS || "/mnt/project-files/ai-tests/datasheets2";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const hide = s => String(s).split(KEY).join("<key>");

// Criteria are set from each sheet before any run. box = the part's extents (any order) as [min, max] from the drawing
// (body only, no leads; height from the package's A range); two ranges = only those two must be met. holes = through-hole
// diameters that must be read ([] = none may be made, null = not checked). pitch = the span of the hole centres along each
// axis ([min, max] mm, read from Find holes / the model, never typed); mid = a lone hole must sit on the body's middle line.
const T = (id, file, what, box, more = {}) => ({ id, file, what, box, holes: [], ...more });
const SHEETS = [
  T("DS-01", "ti-rgt0016c.pdf", "TI VQFN-16 RGT 3 × 3 × 1", [[2.9, 3.1], [2.9, 3.1], [0.8, 1.0]]),
  T("DS-02", "ti-ns0016a.pdf", "TI SOP-16 NS 10.2 × 5.3 × 2", [[9.9, 10.5], [5.0, 5.6], [1.4, 2.0]]),
  T("DS-03", "ti-pw0016a.pdf", "TI TSSOP-16 PW 5 × 4.4 × 1.2", [[4.9, 5.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-04", "ti-pwp0028c.pdf", "TI HTSSOP-28 PWP 9.7 × 4.4 × 1.2", [[9.6, 9.8], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-05", "ti-ktt0003b.pdf", "TI TO-263 KTT 10.2 wide, 4.83 high", [[9.91, 10.41], [4.45, 4.83]]),
  T("DS-06", "ti-ngn0008a.pdf", "TI WSON-8 NGN 4 × 4 × 0.8", [[3.9, 4.1], [3.9, 4.1], [0.7, 0.8]]),
  T("DS-07", "ti-ndp0003b.pdf", "TI TO-252 NDP 6.5 × 6.1 × 2.4", [[6.35, 6.73], [5.97, 6.22], [2.0, 2.55]]),
  T("DS-08", "ti-dcy0004a.pdf", "TI SOT-223 DCY 6.5 × 3.5 × 1.8", [[6.3, 6.7], [3.3, 3.7], [1.5, 1.8]]),
  T("DS-09", "ti-kc0005a.pdf", "TI TO-220-5 KC 10.2 wide, 4.4 thick, tab hole Ø3.71..3.96", [[9.65, 10.67], [4.06, 4.83]], { holes: [[3.71, 3.96]], mid: true }),
  T("DS-10", "ti-kcs0003b.pdf", "TI TO-220 KCS 10.2 wide, 4.6 thick, tab hole Ø3.84", [[9.96, 10.36], [4.4, 4.7]], { holes: [[3.6, 4.0]], mid: true }),
  T("DS-11", "ti-rte0016c.pdf", "TI WQFN-16 RTE 3 × 3 × 0.8", [[2.9, 3.1], [2.9, 3.1], [0.7, 0.8]]),
  T("DS-12", "ti-d0014a.pdf", "TI SOIC-14 D 8.65 × 3.9 × 1.75", [[8.55, 8.75], [3.8, 4.0], [1.0, 1.75]]),
  T("DS-13", "ti-db0014a.pdf", "TI SSOP-14 DB 6.2 × 5.3 × 2", [[5.9, 6.5], [5.0, 5.6], [1.4, 2.0]]),
  T("DS-14", "ti-j0014a.pdf", "TI CDIP-14 J 19.5 × 7 × 5", [[18.5, 20.0], [6.0, 7.9], [3.0, 5.08]]),
  T("DS-15", "ti-pw0014a.pdf", "TI TSSOP-14 PW 5 × 4.4 × 1.2", [[4.9, 5.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-16", "ti-kvu0003a.pdf", "TI TO-252 KVU 6.5 × 6.1 × 2.4", [[6.35, 6.73], [5.97, 6.22], [2.0, 2.52]]),
  T("DS-17", "ti-ddf0008a.pdf", "TI SOT-23-8 DDF 2.9 × 1.6 × 1.1", [[2.75, 3.05], [1.45, 1.75], [0.7, 1.1]]),
  T("DS-18", "ti-pw0008a.pdf", "TI TSSOP-8 PW 3 × 4.4 × 1.2", [[2.9, 3.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-19", "ti-dgk0008a.pdf", "TI VSSOP-8 DGK 3 × 3 × 1.1", [[2.9, 3.1], [2.9, 3.1], [0.8, 1.1]]),
  T("DS-20", "ti-dsg0008a.pdf", "TI WSON-8 DSG 2 × 2 × 0.8", [[1.9, 2.1], [1.9, 2.1], [0.7, 0.8]]),
  T("DS-21", "ti-dda0008b.pdf", "TI SO PowerPAD-8 DDA 4.9 × 3.9 × 1.7", [[4.8, 5.0], [3.8, 4.0], [1.3, 1.7]]),
  T("DS-22", "ti-dbv0005a.pdf", "TI SOT-23-5 DBV 2.9 × 1.6 × 1.45", [[2.75, 3.05], [1.45, 1.75], [0.9, 1.45]]),
  T("DS-23", "ti-dw0016a.pdf", "TI SOIC-16 wide DW 10.3 × 7.5 × 2.65", [[10.1, 10.5], [7.4, 7.6], [2.0, 2.65]]),
  T("DS-24", "ti-dck0005a.pdf", "TI SC70-5 DCK 2 × 1.25 × 1.1", [[1.85, 2.15], [1.1, 1.4], [0.8, 1.1]]),
  T("DS-25", "ti-dbz0003a.pdf", "TI SOT-23-3 DBZ 2.9 × 1.3 × 1.12", [[2.8, 3.04], [1.2, 1.4], [0.89, 1.12]]),
  T("DS-26", "ti-lp0003a.pdf", "TI TO-92 LP 4.8 wide, 5.34 high", [[4.4, 5.21], [4.3, 5.34]]),
  T("DS-27", "ti-drl0006a.pdf", "TI SOT-563 DRL 1.6 × 1.2 × 0.6", [[1.5, 1.7], [1.1, 1.3], [0.5, 0.6]]),
  T("DS-28", "ti-ddc0006a.pdf", "TI SOT-23-6 DDC 2.9 × 1.6 × 1.1", [[2.75, 3.05], [1.45, 1.75], [0.7, 1.1]]),
  T("DS-29", "on-29-11.pdf", "onsemi TO-92 case 29-11 4.8 wide, 5.3 high", [[4.45, 5.2], [4.32, 5.33]]),
  T("DS-30", "on-318-08.pdf", "onsemi SOT-23 case 318-08 2.9 × 1.3 × 1.1", [[2.8, 3.04], [1.2, 1.4], [0.89, 1.11]]),
  T("DS-31", "on-340l-02.pdf", "onsemi TO-247 case 340L 15.9 wide, 5 thick, hole Ø3.6", [[15.4, 16.3], [4.7, 5.3]], { holes: [[3.5, 3.7]], mid: true }),
  T("DS-32", "on-369c.pdf", "onsemi DPAK case 369C 6.5 × 6.1 × 2.3", [[6.35, 6.73], [5.97, 6.22], [2.18, 2.38]]),
  T("DS-33", "on-418b-04.pdf", "onsemi D2PAK case 418B 10 wide, 4.5 high", [[9.65, 10.29], [4.06, 4.83]]),
  T("DS-34", "on-751-07.pdf", "onsemi SOIC-8 case 751-07 4.9 × 3.9 × 1.75", [[4.8, 5.0], [3.8, 4.0], [1.35, 1.75]]),
  T("DS-35", "on-626-05.pdf", "onsemi PDIP-8 case 626-05 9.8 × 6.35 × 4.2", [[9.02, 10.16], [6.1, 7.11], [2.92, 5.33]]),
  T("DS-36", "on-646-06.pdf", "onsemi PDIP-14 case 646-06 19.2 × 6.35 × 4", [[18.67, 19.69], [6.1, 7.11], [2.92, 5.33]]),
  T("DS-37", "on-948f-01.pdf", "onsemi TSSOP-16 case 948F 5 × 4.4 × 1.2", [[4.9, 5.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-38", "ham-1590A.pdf", "Hammond 1590A box 92.6 × 38.5 × 31", [[92.1, 93.1], [38.0, 39.0], [26.5, 31.5]], { holes: null }),
  T("DS-39", "ham-1590B.pdf", "Hammond 1590B box 112.4 × 60.5 × 31", [[111.9, 112.9], [60.0, 61.0], [26.5, 31.5]], { holes: null }),
  T("DS-40", "ham-1590BB.pdf", "Hammond 1590BB box 119.5 × 94 × 34", [[119.0, 120.0], [93.5, 94.5], [29.0, 34.5]], { holes: null }),
  T("DS-41", "ham-1590N1.pdf", "Hammond 1590N1 box 121.2 × 65.5 × 39.8", [[120.7, 121.7], [65.0, 66.0], [35.0, 40.3]], { holes: null }),
  T("DS-42", "ham-1550A.pdf", "Hammond 1550A box 89 × 35 × 30.1", [[88.5, 89.5], [34.5, 35.5], [25.0, 30.6]], { holes: null }),
  T("DS-43", "ham-1591XXBSBK.pdf", "Hammond 1591XXB box 113.8 × 63.3 × 31", [[113.3, 114.3], [62.8, 63.8], [27.0, 31.5]], { holes: null }),
  T("DS-44", "ham-1455C801.pdf", "Hammond 1455C801 extrusion 80 × 54.1 × 23", [[78.0, 84.0], [53.5, 58.0], [22.5, 27.0]], { holes: null }),
  T("DS-45", "ss-cfm-50.pdf", "Same Sky CFM-50 fan 50 × 50 × 10.6, 4 × Ø4.3 on 40", [[49.5, 50.5], [49.5, 50.5], [10.1, 11.1]], { holes: [[4.1, 4.5]], pitch: [39.7, 40.3] }),
  T("DS-46", "ss-cfm-120.pdf", "Same Sky CFM-120 fan 120 × 120 × 25.4/38, 4 × Ø4.5 on 105", [[119.5, 120.5], [119.5, 120.5], [24.9, 38.5]], { holes: [[4.3, 4.7]], pitch: [104.7, 105.3] }),
  T("DS-47", "ss-pj-002a.pdf", "Same Sky PJ-002A jack 9 × 14.4 × 11, bore Ø6.5", [[8.5, 9.5], [13.9, 14.9], [10.5, 11.5]], { holes: [[6.2, 6.7]] }),
  T("DS-48", "ss-pj-102a.pdf", "Same Sky PJ-102A jack 9 × 14.4 × 11, bore Ø6.4", [[8.5, 9.5], [13.9, 14.9], [10.5, 11.5]], { holes: [[6.1, 6.6]] }),
  T("DS-49", "ss-cmi-9605.pdf", "Same Sky CMI-9605 buzzer Ø9.6 × 5.5, sound hole Ø1.4", [[9.4, 9.8], [9.4, 9.8], [5.0, 6.0]], { holes: null }),
  T("DS-50", "omron-g5le.pdf", "Omron G5LE relay 22.5 × 16.5 × 19 max", [[22.0, 22.6], [16.0, 16.6], [18.5, 19.1]]),
];

const { browser, pg } = await open("aidatasheets");
const calls = [];
await pg.route("https://openrouter.ai/**", async route => {
  const r = route.request(), t0 = Date.now();
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  const headers = { ...r.headers() };
  for (const h of ["host", "origin", "referer", "content-length", "accept-encoding"]) delete headers[h];
  const rec = { url: r.url(), size: (r.postData() ?? "").length };
  try {
    const res = await fetch(r.url(), { method: r.method(), headers, body: r.method() === "GET" ? undefined : r.postDataBuffer() });
    const body = Buffer.from(await res.arrayBuffer());
    rec.status = res.status; rec.ms = Date.now() - t0; rec.reply = body.toString("utf8");
    calls.push(rec);
    return route.fulfill({ status: res.status, headers: { ...cors, "content-type": res.headers.get("content-type") ?? "application/json" }, body }).catch(() => {});
  } catch (e) {
    rec.status = 0; rec.ms = Date.now() - t0; rec.reply = String(e); calls.push(rec);
    return route.abort().catch(() => {});
  }
});

// Set-up by hand, as RM-0.
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on");
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "openrouter");
await pg.click("#pp-assistant [data-ai=key]");
await pg.keyboard.type(KEY, { delay: 2 });
await pg.fill("#pp-assistant [data-ai=fast]", MODEL);
await pg.fill("#pp-assistant [data-ai=reasoning]", MODEL);
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready", null, { timeout: 10000 });
await pg.click(".ai-fromdrw > summary");
await pg.waitForSelector('.ai-fromdrw[open] [data-fd="file"]');

const inside = (v, [a, b]) => v >= a - 1e-6 && v <= b + 1e-6;
/** Sorted extents matched against the ranges, best pairing (ranges sorted by their middle). */
function boxFits(ext, ranges) {
  const e = [...ext].sort((a, b) => a - b), want = [...ranges].sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  if (want.length === 3) return want.every((r, i) => inside(e[i], r));
  // two ranges: each must be met by some extent
  return want.every(r => e.some(v => inside(v, r)));
}

for (const sh of SHEETS) {
  if (ONLY.length && !ONLY.includes(sh.id)) continue;
  const n = calls.length, t0 = Date.now();
  await pg.setInputFiles('[data-fd="input"]', { name: sh.file, mimeType: "application/pdf", buffer: readFileSync(`${DS}/${sh.file}`) });
  // The new file must be loaded (no table left from the sheet before) before Read.
  await pg.waitForFunction(() => !document.querySelector("[data-fd-row]") && document.querySelector('[data-fd="read"]:not([disabled])'), null, { timeout: 60000 });
  await pg.click('[data-fd="read"]');
  await pg.waitForSelector("[data-v=fdreading]", { timeout: 10000 }).catch(() => {});
  while (calls.length === n && Date.now() - t0 < 300000) await pg.waitForTimeout(500);
  await pg.waitForFunction(() => !document.querySelector("[data-v=fdreading]"), null, { timeout: 300000 });
  await idle(pg);
  const table = await pg.evaluate(() => ({
    err: document.querySelector("[data-v=fderr]")?.textContent ?? "",
    rows: [...document.querySelectorAll("[data-fd-row]")].map(li => ({
      name: li.querySelector(".ai-fdrh strong")?.textContent ?? "",
      cells: Object.fromEntries([...li.querySelectorAll("[data-fd-v]")].map(i => [i.dataset.fdV.split(":")[1], `${i.value}${i.closest(".ai-fdin")?.querySelector(".ai-cellmark")?.dataset.mark?.[0] ?? ""}`])),
    })),
    why: document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "",
    canBuild: !document.querySelector('[data-fd="build"]')?.disabled,
  }));
  const imgT = await snap(pg, `${sh.id}-table`);
  // A hole the sheet places by a note only: type its centre by hand (middle of the width, 2.8 mm from the far edge), as a person would.
  let typed = null;
  for (let k = 0; k < 3 && !table.canBuild && /Depth is missing/.test(table.why2 ?? table.why); k++) {
    // A tab hole goes through: tick Through, as a person would.
    const thru = await pg.$("[data-fd-thru]");
    if (!thru) break;
    await thru.click(); await idle(pg);
    table.canBuild = await pg.evaluate(() => !document.querySelector('[data-fd="build"]')?.disabled);
    table.why2 = await pg.evaluate(() => document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "");
    typed = (typed ?? "") + "thru ";
  }
  if (!table.canBuild && /Centres/.test(table.why2 ?? table.why)) {
    const blk = table.rows.find(r => /block/i.test(r.name));
    const L = parseFloat(blk?.cells.L), W = parseFloat(blk?.cells.W);
    const fields = await pg.$$('[data-fd-v$=":at"]');
    for (const f of fields) {
      if ((await f.inputValue()).trim()) continue;
      // A cylinder's centres count from its axis: a lone hole sits on it.
      const at = sh.at ?? (blk ? `${(L / 2).toFixed(2)}, ${(W - 2.8).toFixed(2)}` : "0, 0");
      typed = (typed ?? "") + at;
      await f.click(); await f.fill(at); await pg.keyboard.press("Tab"); await idle(pg);
    }
    table.canBuild = await pg.evaluate(() => !document.querySelector('[data-fd="build"]')?.disabled);
    table.why2 = await pg.evaluate(() => document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "");
  }
  let built = null, imgB = null;
  if (table.canBuild && await pg.$('[data-fd="build"]')) {
    await pg.click('[data-fd="build"]');
    await pg.waitForFunction(() => document.querySelector("[data-fd-view]") || document.querySelector(".ai-fd-cmp") && !document.querySelector('[data-fd="build"]')?.textContent.includes("…"), null, { timeout: 300000 }).catch(() => {});
    await pg.waitForFunction(() => !document.querySelector(".ai-fd-cmp [role=status]"), null, { timeout: 60000 }).catch(() => {});
    await idle(pg);
    built = await pg.evaluate(() => {
      const d = window.__sv.model?.last();
      const b = d?.box ?? null;
      return { volume: d?.props?.volume ?? 0, box: document.querySelector("[data-v=fdbox]")?.textContent ?? "",
        made: [...document.querySelectorAll("[data-fd-cmp]")].map(e => `${e.textContent}`), ext: b ? [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z] : null };
    });
    if (!built.ext) built.ext = (built.box.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    imgB = await snap(pg, `${sh.id}-built`);
  }
  const holes = table.rows.filter(r => /hole/i.test(r.name));
  const holeDs = holes.map(r => parseFloat(r.cells.d));
  const centres = holes.flatMap(r => String(r.cells.at ?? "").replace(/[a-z]$/, "").split(";").map(p => p.split(",").map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite)));
  const blk = table.rows.find(r => /block|cylinder/i.test(r.name));
  const boxOk = !!built && boxFits(built.ext, sh.box);
  const holesOk = sh.holes === null || (sh.holes.every(r => holeDs.some(d => inside(d, r))) && (sh.holes.length > 0 || holeDs.length === 0));
  let posOk = true, pos = null;
  if (sh.pitch) {
    const span = k => centres.length ? Math.max(...centres.map(c => c[k])) - Math.min(...centres.map(c => c[k])) : 0;
    pos = { n: centres.length, sx: span(0), sy: span(1) };
    posOk = !typed && centres.length >= 4 && inside(pos.sx, sh.pitch) && inside(pos.sy, sh.pitch);
  } else if (sh.mid) {
    const L = parseFloat(blk?.cells.L), W = parseFloat(blk?.cells.W);
    pos = { centres, L, W };
    posOk = !typed && centres.length >= 1 && centres.every(([x, y]) => Math.abs(x - L / 2) <= 0.5 || Math.abs(y - W / 2) <= 0.5);
  }
  const mine = calls.slice(n);
  check(sh.id, boxOk && holesOk && posOk, `${sh.what}: part box, holes and hole places within the sheet's limits`,
    { s: Math.round((Date.now() - t0) / 1000), requests: mine.length, statuses: mine.map(c => c.status), err: hide(table.err), table: table.rows, why: table.why, typed, why2: table.why2, built, holeDs, pos, boxOk, holesOk, posOk }, imgT, imgB);
  if (await pg.$("#rp-ai [data-ai=discard]")) { await pg.click("#rp-ai [data-ai=discard]"); await idle(pg); }
}
const sum = calls.filter(c => /chat\/completions/.test(c.url)).map(c => { let tok = null; try { tok = JSON.parse(c.reply).usage ?? null; } catch {} return { status: c.status, ms: c.ms, sent: c.size, tok }; });
check("RM-ds-usage", true, "requests made", { n: sum.length, calls: sum });
await finish(browser, pg);
