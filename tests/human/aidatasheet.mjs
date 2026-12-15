// Part from a drawing on real manufacturer datasheets with a real model (docs/ai-tests.md part B, RM-21..RM-24).
// Each sheet is a package or mechanical drawing page of a real part (onsemi TO-220 case 221A, TI SOIC-8 D0008A,
// TI TO-220 NDG0003F, Same Sky CFM-40 fan). The page is opened in Assistant ▸ Part from a drawing, read by the model,
// built, and the part's box and hole sizes are compared with the datasheet's own dimensions (min..max).
// Needs OPENROUTER_API_KEY (typed into Settings, never written anywhere) and DS = folder of the sheets
// (default /mnt/project-files/ai-tests/datasheets; the vendors' files are never committed). ONLY = ids. MODEL overrides.
import { readFileSync } from "node:fs";
import { open, snap, check, finish, idle } from "./lib.mjs";

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.log("OPENROUTER_API_KEY is not set: nothing to run"); process.exit(2); }
const MODEL = process.env.MODEL || "deepseek/deepseek-v4.1-flash-1214";
const DS = process.env.DS || "/mnt/project-files/ai-tests/datasheets";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const hide = s => String(s).split(KEY).join("<key>");

// box = the part's three extents (any order) as [min, max] ranges from the sheet; holes = through-hole diameters.
const SHEETS = [
  { id: "RM-21", file: "onsemi-to220-221a.pdf", what: "onsemi TO-220 case 221A: body D 9.66..10.53, E 14.48..15.75, A 4.07..4.83, hole ØP 3.60..4.09",
    box: [[9.66, 10.53], [14.48, 15.75], [4.07, 4.83]], holes: [[3.6, 4.09]] },
  { id: "RM-22", file: "ti-soic8-d0008a.pdf", what: "TI SOIC-8 D0008A: body 4.81..5.00 × 3.81..3.99, 1.75 max high (no holes)",
    box: [[4.81, 5.0], [3.81, 3.99], [1.0, 1.75]], holes: [] },
  { id: "RM-23", file: "ti-to220-ndg0003f.pdf", what: "TI TO-220 NDG0003F: body 10.16 (9.91..10.41) wide, 4.57 (4.45..4.69) high, tab hole Ø3.84 (3.79..3.89)",
    box: [[9.91, 10.41], [4.45, 4.69]], holes: [[3.79, 3.89]] },
  { id: "RM-24", file: "samesky-cfm40-fan.pdf", at: "4, 4; 36, 4; 4, 36; 36, 36", what: "Same Sky CFM-40 fan: 40 ± 0.5 square, 10.6 ± 0.5 deep, 4 × Ø4.3 ± 0.2 holes on 32 ± 0.3",
    box: [[39.5, 40.5], [39.5, 40.5], [10.1, 11.1]], holes: [[4.1, 4.5]] },
];

const { browser, pg } = await open("aidatasheet");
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
      const at = sh.at ?? `${(L / 2).toFixed(2)}, ${(W - 2.8).toFixed(2)}`;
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
  const holeDs = table.rows.filter(r => /hole/i.test(r.name)).map(r => parseFloat(r.cells.d));
  const boxOk = !!built && boxFits(built.ext, sh.box);
  const holesOk = sh.holes.every(r => holeDs.some(d => inside(d, r))) && (sh.holes.length > 0 || holeDs.length === 0);
  const mine = calls.slice(n);
  check(sh.id, boxOk && holesOk, `${sh.what}: part box and holes within the sheet's limits`,
    { s: Math.round((Date.now() - t0) / 1000), requests: mine.length, statuses: mine.map(c => c.status), err: hide(table.err), table: table.rows, why: table.why, typed, why2: table.why2, built, holeDs, boxOk, holesOk }, imgT, imgB);
  if (await pg.$("#rp-ai [data-ai=discard]")) { await pg.click("#rp-ai [data-ai=discard]"); await idle(pg); }
}
const sum = calls.filter(c => /chat\/completions/.test(c.url)).map(c => { let tok = null; try { tok = JSON.parse(c.reply).usage ?? null; } catch {} return { status: c.status, ms: c.ms, sent: c.size, tok }; });
check("RM-ds-usage", true, "requests made", { n: sum.length, calls: sum });
await finish(browser, pg);
