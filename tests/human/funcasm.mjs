// Functional tests of assemblies, mass properties and files (A rows of docs/functional-tests.md): what each command
// makes, checked against values worked out by hand. Parts: a pin Ø20 × 60 and a plate 100 × 60 × 20 with a Ø20 hole
// at x 25, both made by clicks. Every action is a real click, key or pick; window.__sv is only read.
import { open, snap, check, finish, idle, clickAt, openFiles } from "./lib.mjs";
import { makePart, faceSpot } from "./mates.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = id => !ONLY || ONLY.some(o => id.startsWith(o));
const { browser, pg } = await open("funcasm");
const files = {};
pg.on("download", async d => { const p = await d.path().catch(() => null); if (p) files[d.suggestedFilename()] = readFileSync(p); });
const num = s => parseFloat(String(s ?? "").replace(/[\s  ,]/g, "").replace(/[^\d.eE+-]/g, ""));
const PI = Math.PI;
const PLATE_V = 100 * 60 * 20 - PI * 100 * 20;            // 113716.81
const PIN_V = PI * 100 * 60;                               // 18849.56
const PLATE_CX = -(PI * 100 * 20 * 25) / PLATE_V;          // −1.3813: the hole at x 25 takes material from the +x side
const OVERLAP = PI * 100 * 20;                             // the pin through the plate's full thickness

const mass = async () => {
  await pg.click("#cm-t-evaluate").catch(() => {});
  await pg.waitForTimeout(200);
  if (!(await pg.isVisible("#mp-panel"))) await pg.click("#mp-btn");
  await pg.waitForTimeout(1200);
  return pg.evaluate(() => {
    const p = document.querySelector("#mp-panel");
    if (!p || p.hidden) return null;
    const kv = {};
    const ks = [...p.querySelectorAll(".mp-kv .k")], vs = [...p.querySelectorAll(".mp-kv .v")];
    ks.forEach((k, i) => { kv[k.textContent.trim()] = vs[i]?.textContent.trim(); });
    const com = [...p.querySelectorAll(".mp-grid .mp-c")].slice(0, 3).map(c => c.textContent.replace(/^.*=\s*/, "").trim());
    return { kv, com };
  });
};
const closeMass = async () => {
  if (await pg.isVisible("#mp-panel")) await pg.click("#mp-btn").catch(() => {});
  await pg.waitForTimeout(300);
  await pg.click("#cm-t-assembly").catch(() => {});
};
const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => ({ id: c.id, name: c.name, fixed: !!c.fixed, at: [c.tf[3], c.tf[7], c.tf[11]] })));

// ---- part mass properties
await makePart(pg, { r: 10, depth: 60 });                 // pin
await makePart(pg, { w: 100, h: 60, r: 10 });              // plate
if (want("A-mass")) {
  const m = await mass();
  const v = num(m?.kv.Volume), cx = num(m?.com[0]), cz = num(m?.com[2]);
  check("A-mass", Math.abs(v - PLATE_V) < 0.5 && Math.abs(cx - PLATE_CX) < 0.01 && Math.abs(cz - 10) < 0.01,
    `plate with a Ø20 hole at x 25: volume ${PLATE_V.toFixed(2)} mm³, centre of mass x ${PLATE_CX.toFixed(4)}, z 10`, m, await snap(pg, "part-mass"));
  await closeMass();
}

// ---- assembly: plate fixed, pin inserted
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForTimeout(300);
await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click();
await pg.waitForTimeout(800);
const vp = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await pg.waitForTimeout(1500);
await idle(pg);

// Move component: the pin to the origin, so it passes through the plate's solid part (the hole is at x 25).
{
  const c = await comps();
  const pinRow = pg.locator(`#asm-tree .ft-row[data-id="${c[1].id}"]`);
  await pinRow.click();
  await pg.waitForTimeout(300);
  await pg.click('#asm-tools [data-ac="move"]');
  await pg.waitForSelector('#asm-pm input[data-pose="x"]');
  for (const [k, v] of [["x", "0"], ["y", "0"], ["z", "0"], ["rx", "0"], ["ry", "0"], ["rz", "0"]]) {
    const i = await pg.$(`#asm-pm input[data-pose="${k}"]`);
    await i.fill(v); await i.press("Enter");
    await pg.waitForTimeout(400);
  }
  if (await pg.isVisible("#asm-pm [data-a=ok]")) await pg.click("#asm-pm [data-a=ok]");
  await pg.waitForTimeout(1200);
  await idle(pg);
  await pg.mouse.move(vp[0], vp[1]);
  await pg.keyboard.press("f");
  await pg.waitForTimeout(800);
  const c2 = await comps();
  check("A-move", c2.length === 2 && c2[1].at.every(x => Math.abs(x) < 1e-6), "Move component: typed 0, 0, 0 puts the pin's origin at the assembly origin", c2, await snap(pg, "moved"));
}

if (want("A-interfere")) {
  await pg.click("#cm-t-assembly").catch(() => {});
  await pg.click('#asm-tools [data-ac="interfere"]');
  await pg.waitForFunction(() => document.querySelector("#asm-pm [data-istatus]"), null, { timeout: 120000 });
  await pg.waitForTimeout(500);
  const r = await pg.evaluate(() => ({ status: document.querySelector("#asm-pm [data-istatus]")?.textContent ?? "", rows: document.querySelectorAll("#asm-pm .pm-items > *").length }));
  // status "1 interference · 6283.19 mm³"
  const v = num(r.status.split("·")[1]);
  check("A-interfere", /^1 interference/.test(r.status) && Math.abs(v - OVERLAP) < 1, `Interference: the pin through the plate overlaps π·10²·20 = ${OVERLAP.toFixed(2)} mm³`, r, await snap(pg, "interference"));
  await pg.click('#asm-tools [data-ac="interfere"]');
  await pg.waitForTimeout(400);
}

if (want("A-asmmass")) {
  // nothing picked: the whole assembly
  await pg.mouse.move(vp[0], vp[1]);
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(300);
  const m = await mass();
  const v = num(m?.kv.Volume), cz = num(m?.com[2]), cx = num(m?.com[0]);
  const V = PLATE_V + PIN_V, CZ = (PLATE_V * 10 + PIN_V * 30) / V, CX = PLATE_V * PLATE_CX / V;
  check("A-asmmass", Math.abs(v - V) < 1 && Math.abs(cz - CZ) < 0.01 && Math.abs(cx - CX) < 0.01,
    `assembly mass properties = the parts added: volume ${V.toFixed(2)}, centre of mass x ${CX.toFixed(4)}, z ${CZ.toFixed(4)}`, m, await snap(pg, "asm-mass"));
  await closeMass();
}

if (want("A-mirror")) {
  // Mirror components about the plate's +X side face (x = 50). A copy keeps the plate's hand: x → 100 + x, so its
  // centre of mass goes to 100 + PLATE_CX; the opposite hand is the plate mirrored: x → 100 − x, centre 100 − PLATE_CX.
  const PX = "f => f.type === 'plane' && f.normal[0] > 0.99";
  const run = async opposite => {
    const c = await comps();
    await pg.locator(`#asm-tree .ft-row[data-id="${c[0].id}"]`).click();
    await pg.waitForTimeout(300);
    await pg.click('#asm-tools [data-ac="amirror"]');
    await pg.waitForSelector('#asm-pm [data-focus="dir"]');
    const spot = await faceSpot(pg, 0, PX);
    if (spot) await clickAt(pg, spot);
    await pg.waitForTimeout(800);
    const tag = opposite ? "opposite" : "copy";
    if (opposite) { await pg.click(`#asm-pm input[data-hand="${c[0].id}"]`); await pg.waitForTimeout(800); }
    const panel = await pg.evaluate(() => ({ title: document.querySelector("#asm-pm h3")?.textContent, hands: [...document.querySelectorAll("#asm-pm input[data-hand]")].map(i => i.checked) }));
    const preview = await snap(pg, `mirror-${tag}-preview`);
    await pg.click("#asm-pm [data-a=ok]");
    await pg.waitForTimeout(2500);
    await idle(pg);
    await pg.mouse.move(vp[0], vp[1]);
    await pg.keyboard.press("Escape");
    await pg.keyboard.press("f");
    await pg.waitForTimeout(800);
    const pats = await pg.evaluate(() => (window.__sv.asm.doc.patterns ?? []).map(p => ({ kind: p.kind, seeds: p.seeds, hands: p.hands })));
    const m = await mass();
    const v = num(m?.kv.Volume), cx = num(m?.com[0]), cz = num(m?.com[2]);
    const V = 2 * PLATE_V + PIN_V, X2 = opposite ? 100 - PLATE_CX : 100 + PLATE_CX;
    const CX = PLATE_V * (PLATE_CX + X2) / V, CZ = (2 * PLATE_V * 10 + PIN_V * 30) / V;
    const hand = pats[0]?.hands?.[c[0].id]?.hand;
    check(`A-mirror-${tag}`, !!spot && spot && pats.length === 1 && pats[0].kind === "mirror" && hand === tag && Math.abs(v - V) < 1 && Math.abs(cx - CX) < 0.01 && Math.abs(cz - CZ) < 0.01,
      `Mirror components (${tag}) of the plate about its x = 50 face: volume ${V.toFixed(2)}, centre of mass x ${CX.toFixed(4)} (mirrored plate at ${X2.toFixed(4)}), z ${CZ.toFixed(4)}`,
      { spot, panel, pats, m, preview }, await snap(pg, `mirror-${tag}-result`));
    await closeMass();
    // put the assembly back as it was for the rows after this one
    await pg.mouse.move(vp[0], vp[1]);
    for (let i = 0; i < 4 && (await pg.evaluate(() => (window.__sv.asm.doc.patterns ?? []).length)); i++) { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(1200); }
    await idle(pg);
  };
  await run(false);
  await run(true);
}

if (want("A-bom")) {
  // a second pin by copy and paste: the BOM counts 2 of the pin, 1 of the plate
  const c = await comps();
  await pg.locator(`#asm-tree .ft-row[data-id="${c[1].id}"]`).click();
  await pg.waitForTimeout(300);
  await pg.mouse.move(vp[0], vp[1]);
  await pg.keyboard.press("Control+c");
  await pg.keyboard.press("Control+v");
  await pg.waitForTimeout(1500);
  await idle(pg);
  await pg.click('#asm-tools [data-ac="bom"]');
  await pg.waitForTimeout(800);
  const rows = await pg.$$eval("#asm-bom-body tbody tr", trs => trs.map(tr => [...tr.cells].map(c => c.textContent.trim())));
  const qty = rows.map(r => Number(r[5])).sort();
  check("A-bom", (await comps()).length === 3 && rows.length === 2 && qty.join(",") === "1,2", "BOM after copy and paste of the pin: two rows, quantities 2 and 1", { rows }, await snap(pg, "bom"));
  await pg.click('#asm-bom [data-a="close"]').catch(() => {});
  await pg.waitForTimeout(300);
}

if (want("A-step")) {
  // File ▸ Export… ▸ STEP of the assembly, opened again: same solids, same volume
  const before = Object.keys(files).length;
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="export"]');
  await pg.waitForTimeout(500);
  await pg.click('#export-dlg input[name="xf"][value="step"]');
  await pg.click('#export-dlg [data-a="ok"]');
  for (let i = 0; i < 120 && !Object.keys(files).some(f => /\.(step|stp)$/i.test(f)); i++) await pg.waitForTimeout(500);
  const name = Object.keys(files).find(f => /\.(step|stp)$/i.test(f));
  let got = null;
  if (name) {
    const dir = (process.env.HT_OUT || "/tmp") + "/funcasm-files";
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${name}`, files[name]);
    await openFiles(pg, [`${dir}/${name}`]);
    await pg.waitForFunction(() => !document.querySelector("#app").classList.contains("asm") && window.__sv.viewer.parts.length >= 3, null, { timeout: 120000 }).catch(() => {});
    await pg.waitForTimeout(1500);
    const m = await mass();
    got = { name, parts: await pg.evaluate(() => window.__sv.viewer.parts.length), m };
  }
  const v = num(got?.m?.kv.Volume), V = PLATE_V + 2 * PIN_V;
  check("A-step", got && got.parts === 3 && Math.abs(v - V) / V < 2e-3, `STEP export of the assembly opened again: 3 solids, volume ${V.toFixed(2)} mm³`, got, await snap(pg, "step-reopened"));
}

await finish(browser, pg);
