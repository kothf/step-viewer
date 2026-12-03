// Board studies of the test boards made by tests/fixtures/thermal/make-boards.ts (December test round, item 3): each
// board's STEP and its thermal package (or heat-source CSV alone) opened together, the map checked, Simulate, Solve,
// and the study's answer checked: all the package's power goes in and out, every part has a temperature, parts with a
// limit are compared with it. BOARDS = folder (default /mnt/project-files/thermal-boards), ONLY = board keys.
import { open, snap, idle, check, finish, openFiles } from "./lib.mjs";
const DIR = process.env.BOARDS || "/mnt/project-files/thermal-boards";
const ONLY = process.env.ONLY?.split(",");
const BOARDS = [
  { key: "el34-pp", files: ["el34-pp.step", "el34-pp-thermal.zip"], bodies: 14, parts: 13, w: 115.86 },
  { key: "ecc83-pre", files: ["ecc83-pre.step", "ecc83-pre-heat-sources.csv"], bodies: 9, parts: 8, w: 4.16, sources: true },
  { key: "ecc83-pre-map", files: ["ecc83-pre.step", "ecc83-pre-thermal.zip"], bodies: 9, parts: 8, w: 4.16 },
  { key: "psu-reg", files: ["psu-reg.step", "psu-reg-thermal.zip"], bodies: 12, parts: 8, w: 10.22, sink: true },
];
for (const b of BOARDS) {
  if (ONLY && !ONLY.includes(b.key)) continue;
  const { browser, pg } = await open(`board-${b.key}`);
  const t0 = Date.now();
  await openFiles(pg, b.files.map(f => `${DIR}/${f}`));
  await pg.waitForFunction(s => { const t = window.__sv.thermal.state(); return t && (s ? t.sourcesOnly : t.drawn); }, b.sources, { timeout: 180000 });
  await idle(pg);
  const m = await pg.evaluate(() => { const s = window.__sv.thermal.state(); return { parts: s.parts, missing: s.missing, problems: s.problems?.map(p => p.text ?? p.kind ?? p), bodies: window.__sv.viewer.parts.length }; });
  check(`${b.key}-1`, m.parts === b.parts && m.missing.length === 0 && m.bodies === b.bodies, `${b.key}: the package's ${b.parts} parts all match bodies of the STEP`, { ...m, s: (Date.now() - t0) / 1000 }, await snap(pg, `${b.key}-map`));

  const t1 = Date.now();
  await pg.click('#th-tools [data-th="simulate"]');
  await pg.waitForFunction(n => window.__sv.asm.doc?.components.length === n && !window.__sv.asm.building && document.querySelector("#asm-busy").hidden && window.__sv.viewer.parts.length === n, b.bodies, { timeout: 300000 });
  await pg.waitForTimeout(1500);
  const made = await pg.evaluate(() => ({ comps: [...document.querySelectorAll("#sim-tree .sim-complist li")].map(li => li.textContent.replace(/\s+/g, " ").trim()),
    rows: [...document.querySelectorAll("#sim-tree .sim-row")].map(r => r.innerText.replace(/\s+/g, " ").trim()) }));
  check(`${b.key}-2`, made.comps.length === b.bodies && made.rows.some(r => /Heat from package/.test(r)) && made.rows.some(r => /Convection|Radiation/.test(r)),
    `${b.key}: Simulate makes an assembly of the ${b.bodies} bodies with heat from the package and cooling to the air`, { ...made, s: (Date.now() - t1) / 1000 }, await snap(pg, `${b.key}-study`));

  const t2 = Date.now();
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 1800000 });
  await pg.waitForTimeout(800);
  const s = await pg.evaluate(() => window.__sv.sim.state());
  const tab = await pg.evaluate(() => ({
    comps: [...document.querySelectorAll("#sim-tree .sim-tcomps tbody tr")].map(r => [...r.children].map(c => c.textContent.trim()).join(" | ")),
    parts: [...document.querySelectorAll("#sim-tree .sim-ptemps tbody tr")].map(r => [...r.children].map(c => c.textContent.trim()).join(" | ")),
    paths: [...document.querySelectorAll("#sim-tree .sim-paths tbody tr")].map(r => [...r.children].map(c => c.textContent.trim()).join(" | ")),
    balance: document.querySelector('#sim-tree [data-v="balance"]')?.textContent, err: document.querySelector('#sim-tree [data-v="error"]')?.textContent,
    near: [...document.querySelectorAll("#sim-tree .sim-near li")].map(l => l.textContent.trim()),
    summary: document.querySelector("#sim-summary")?.innerText.replace(/\s+/g, " ") }));
  const out = (s.thermal?.out ?? []).reduce((a, x) => a + x, 0);
  const temps = (s.thermal?.comps ?? []).map(c => c.max);
  check(`${b.key}-3`, !s.error && Math.abs((s.thermal?.applied ?? 0) - b.w) < 0.02 && Math.abs(out - b.w) < 0.02 * b.w && temps.length === b.bodies && temps.every(t => Number.isFinite(t) && t > 0 && t < 1000),
    `${b.key}: the study solves; the package's ${b.w} W go in and leave again, every body has a temperature`,
    { error: s.error, applied: s.thermal?.applied, out, passes: s.passes?.length, threads: s.threads, ...tab, s: (Date.now() - t2) / 1000 }, await snap(pg, `${b.key}-solved`));
  await finish(browser, pg);
}
