// Weldments by hand, round 3: custom profile from a sketch, coped cut on round tubes, the cut list dialog (properties,
// exclude, CSV, stock bars and cutting plan, sub-weldment), a longer sketch side carrying the cut list along,
// suppressing a member that a trim uses, save and reopen.
import { readFileSync } from "node:fs";
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, saveModel, openFiles, OUT } from "./lib.mjs";
import { state, ok, blank, sketchOn, polyline, rect, look, near, editRow } from "./smwlib.mjs";
const { browser, pg } = await open("weldments3");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const only = (process.env.W_ONLY ?? "").split(",").filter(Boolean);
const want = k => !only.length || only.includes(k);
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const pick = async (k, v) => { await pg.selectOption(`#mc-pm select[data-k="${k}"]`, v); await idle(pg); };
const draft = () => pg.evaluate(() => structuredClone(window.__sv.model.mode().draft ?? null));
const doc = () => pg.evaluate(() => structuredClone(window.__sv.model.store.doc));
const cutItems = () => pg.evaluate(() => (window.__sv.model.last()?.cutList ?? []).map(c => ({ kind: c.kind, desc: c.desc, len: c.length && +c.length.toFixed(2), qty: c.qty, a1: c.angle1, a2: c.angle2 })));
const zoomTo = async r => {
  const box = await pg.evaluate(() => { const b = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
  await pg.mouse.move(box[0] + box[2] / 2, box[1] + box[3] / 2);
  for (let i = 0; i < 40; i++) {
    const [a, b] = [await P(-r, -r), await P(r, r)];
    if (Math.min(a[0], b[0]) > box[0] + 20 && Math.max(a[0], b[0]) < box[0] + box[2] - 20 && Math.min(a[1], b[1]) > box[1] + 20 && Math.max(a[1], b[1]) < box[1] + box[3] - 20) return;
    await pg.mouse.wheel(0, 200); await pg.waitForTimeout(120);
  }
};
const rowMenu = async (text, item) => {
  // The feature's row (a body row in Solid Bodies can carry the same name).
  const id = await pg.evaluate(n => window.__sv.model.store.doc.features.find(f => f.name === n)?.id, text);
  const row = pg.locator(`#mc-tree .ft-row[data-id="${id}"]`);
  await row.click(); await row.click({ button: "right" }); await pg.waitForTimeout(250);
  const b = pg.locator("#mc-menu button", { hasText: item }).first();
  if (!(await b.count())) { await pg.keyboard.press("Escape"); return false; }
  await b.click(); await idle(pg); return true;
};
let S;

// ---------- W7: custom profile from a closed sketch (30 × 20 rectangle on Right) along a 300 mm line ----------
if (want("custom")) {
  await newPart();
  // The profile first, then the path: the member takes the last sketch as its path.
  await sketchOn(pg, "Right (YZ)");
  await zoomTo(60);
  await rect(pg, [0, -15, -10], [0, 15, 10]);
  await ok(pg); await blank(pg);
  await sketchOn(pg, "Top (XY)");
  await zoomTo(250);
  await polyline(pg, [[-150, 0, 0], [150, 0, 0]]);
  await ok(pg); await blank(pg);
  await look(pg, [1, -1, 0.8]);
  await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
  await pick("wtype", "sketch");
  const d = await draft();
  await ok(pg); await blank(pg);
  S = await state(pg);
  const items = await cutItems();
  check("W7", d?.profile === "sketch" && !!d?.psketch && S.bodies === 1 && near(S.v, 30 * 20 * 300, 30) && !S.bad.length && items[0]?.len === 300, "Custom profile: the member takes the closed 30 × 20 sketch as its profile (volume 180 000 mm³)", { profile: d?.profile, psketch: d?.psketch ?? null, segs: d?.segs?.length, v: S.v, items, bad: S.bad }, await snap(pg, "custom-profile"));
}

// ---------- W13: coped cut: two round tubes in an L, butt corner; coped follows the through tube's round ----------
if (want("cope")) {
  await newPart();
  await sketchOn(pg, "Top (XY)");
  await zoomTo(260);
  await polyline(pg, [[-200, 0, 0], [0, 0, 0], [0, 200, 0]]);
  await ok(pg); await blank(pg);
  await look(pg, [0.6, -1, 0.8]);
  await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
  await pick("wtype", "chs");
  await pick("corner", "butt1");
  S = await state(pg); const vSimple = S.v;
  await pick("wcope", "coped");
  S = await state(pg); const vCoped = S.v;
  const d = await draft();
  await ok(pg); await blank(pg);
  S = await state(pg);
  check("W13", d?.coped === true && S.bodies === 2 && !S.bad.length && vCoped > vSimple && vCoped - vSimple < vSimple * 0.02, "Coped cut on round tubes: the butting tube's end follows the through tube's round (a little more material than the square cut)", { size: d?.size, vSimple, vCoped, bodies: S.bodies, bad: S.bad }, await snap(pg, "coped"));
}

// ---------- The frame for the cut list: 600 × 400 SHS 50, a cross rail at x = 0 trimmed to the long rails ----------
if (want("cutlist") || want("sketch") || want("suppress") || want("save")) {
  await newPart();
  await sketchOn(pg, "Top (XY)");
  await zoomTo(450);
  await rect(pg, [-300, -200, 0], [300, 200, 0]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
  // The panel remembers the last member's type and corner (round tube, butt): a person sets them back.
  await pick("wtype", "shs"); await pick("wsize", "50x50x4"); await pick("corner", "miter");
  await ok(pg); await blank(pg);
  await sketchOn(pg, "Top (XY)");
  await zoomTo(450);
  await polyline(pg, [[0, -100, 0], [0, 100, 0]]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
  await pick("wtype", "shs"); await pick("wsize", "50x50x4");
  await ok(pg); await blank(pg);
  await look(pg, [0.3, -0.6, 1]);
  await cmd(pg, "Trim/Extend"); await pg.waitForTimeout(500);
  await pick("wkind", "body");
  await clickAt(pg, await P(0, 0, 25)); await idle(pg);
  await pg.click('#mc-pm [data-focus="wbound"]');
  await clickAt(pg, await P(-150, -200, 25)); await idle(pg);
  await clickAt(pg, await P(-150, 200, 25)); await idle(pg);
  await pick("wplanar", "1");
  await ok(pg); await blank(pg);
  S = await state(pg);
  check("W-frame", S.bodies === 5 && !S.bad.length, "frame + a trimmed cross rail: 5 bodies", { bodies: S.bodies, bad: S.bad, items: await cutItems() }, await snap(pg, "frame"));
}

// ---------- W18 / W19: the cut list dialog ----------
if (want("cutlist") || want("sketch") || want("save")) {
  await cmd(pg, "Cut List");
  await pg.waitForSelector("#wld-cut[open]");
  const rows = await pg.$$eval("#wld-cut-body tbody tr[data-ri]", trs => trs.map(tr => [...tr.querySelectorAll("td")].slice(0, 6).map(td => (td.querySelector("input")?.placeholder ?? td.textContent).trim())));
  // Row 0 = the 650 long rails: description, part number, material.
  const r650 = rows.findIndex(r => r[3] === "650");
  const r350 = rows.findIndex(r => r[3] === "350");
  await pg.fill(`#wld-cut [data-cp=desc][data-ci="${r650}"]`, "Long rail"); await pg.press(`#wld-cut [data-cp=desc][data-ci="${r650}"]`, "Tab");
  await pg.fill(`#wld-cut [data-cp=part][data-ci="${r650}"]`, "FR-001"); await pg.press(`#wld-cut [data-cp=part][data-ci="${r650}"]`, "Tab");
  const matOpt = await pg.$eval(`#wld-cut select[data-cp=mat][data-ci="${r650}"]`, s => [...s.options].map(o => o.value).find(v => /304/.test(v)) ?? [...s.options][2].value);
  await pg.selectOption(`#wld-cut select[data-cp=mat][data-ci="${r650}"]`, matOpt);
  const kg650 = await pg.$eval(`#wld-cut tr[data-ri="${r650}"] [data-wkg]`, e => e.textContent);
  // Exclude the cross rail.
  await pg.check(`#wld-cut [data-cp=excl][data-ci="${r350}"]`);
  const exItem = await pg.$eval(`#wld-cut tr[data-ri="${r350}"] [data-witem]`, e => e.textContent);
  // Stock bar 6000, kerf 3: bars and the cutting plan.
  await pg.fill("#wld-cut [data-wbar=len]", "6000"); await pg.press("#wld-cut [data-wbar=len]", "Tab");
  await pg.fill("#wld-cut [data-wbar=kerf]", "3"); await pg.press("#wld-cut [data-wbar=kerf]", "Tab");
  await pg.waitForTimeout(200);
  const bars = await pg.$$eval("#wld-cut td[data-wbars]", tds => tds.map(t => t.textContent.trim()));
  const plan = await pg.$$eval("#wld-cut .wld-plan li[data-wplan]", lis => lis.map(l => l.textContent.trim()));
  const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click("#wld-cut [data-a=csv]")]);
  const csvPath = `${OUT}/weldments3-cut-list.csv`; await dl.saveAs(csvPath);
  const csv = readFileSync(csvPath, "utf8");
  const img = await snap(pg, "cut-list");
  await pg.click("#wld-cut [data-a=close]"); await idle(pg);
  const d = await doc();
  const props = Object.values(d.cutProps ?? {});
  const own = props.find(p => p.desc === "Long rail");
  check("W18", own?.part === "FR-001" && own?.mat === matOpt && /Long rail/.test(csv) && /FR-001/.test(csv) && !/^.*\b350\b.*$/m.test(csv.split(/Stock lengths/)[0].split("\n").slice(1).join("\n")) && exItem === "—", "Cut list: description, part number and material typed per item, kept in the part; CSV has them and leaves the excluded item out", { rows, own, kg650, exItem, csvHead: csv.split("\n").slice(0, 4) }, img);
  check("W19", d.stock?.len === 6000 && d.stock?.kerf === 3 && bars.length >= 1 && plan.length >= 1, "Stock bar 6000 / kerf 3: bars to buy and a cutting plan under the table", { stock: d.stock, bars, plan }, img);
  // Sub-weldment from the tree: the cut list item of the long rails.
  const cutRow = pg.locator('#mc-tree .ft-row[data-id^="cut:"]').first();
  if (!(await cutRow.count())) { await pg.locator('#mc-tree .ft-row[data-id="folder:cutlist"]').click(); await pg.waitForTimeout(300); }
  await cutRow.click(); await cutRow.click({ button: "right" }); await pg.waitForTimeout(250);
  const made = await pg.locator("#mc-menu button", { hasText: "Create sub-weldment" }).first().click().then(() => true, () => false);
  await idle(pg);
  const d2 = await doc();
  const subRow = await pg.$$eval("#mc-tree .ft-row.wld-sub", r => r.length);
  check("W19b", made && d2.subWelds?.length === 1 && d2.subWelds[0].bodies.length >= 1 && subRow === 1, "Create sub-weldment from a cut list row: a sub-weldment folder holding its bodies", { subs: d2.subWelds, subRow }, await snap(pg, "sub-weldment"));
}

// ---------- W20: the frame's right side moves out 100 mm: members and the cut list follow, properties stay ----------
if (want("sketch") || want("save")) {
  await editRow(pg, "Sketch1");
  await clickAt(pg, await P(300, 50, 0)); await pg.waitForTimeout(200);
  const ep = await pg.$$eval("#mc-pm .pm-entprops input[data-ep]", els => els.map(e => e.dataset.ep));
  for (const k of ["x1", "x2"]) {
    const e = pg.locator(`#mc-pm .pm-entprops input[data-ep="${k}"]`);
    if (await e.count()) { await e.fill("400"); await e.press("Tab"); await pg.waitForTimeout(200); }
  }
  await ok(pg); await blank(pg);
  S = await state(pg);
  const items = await cutItems();
  const d = await doc();
  const long = items.find(i => i.kind === "member" && i.len === 750);
  const props = Object.values(d.cutProps ?? {});
  check("W20", !!long && long.qty === 2 && !S.bad.length && props.some(p => p.desc === "Long rail" && p.part === "FR-001") && d.subWelds?.length === 1, "The sketch's right side moved to x = 400: the long rails become 750, the typed description and part number stay with them", { ep, items, props, bad: S.bad }, await snap(pg, "sketch-change"));
}

// ---------- W22: suppressing the frame member: the trim that stops at it goes along, nothing breaks ----------
if (want("suppress")) {
  const done = await rowMenu("Structural Member1", "Suppress");
  S = await state(pg);
  const d = await doc();
  const trim = d.features.find(f => f.type === "trimext");
  const clear = trim?.suppressed || S.bad.every(b => !/OpenCASCADE|undefined|null|NaN/.test(b) && b.length > 12);
  check("W22", done && d.features.find(f => f.type === "member")?.suppressed && clear && S.bodies === 1, "Suppress the frame member: the Trim/Extend using it is suppressed along (or reports in plain words); the cross rail stays", { done, trimSup: trim?.suppressed, supBy: trim?.supBy, bad: S.bad, bodies: S.bodies }, await snap(pg, "suppress"));
  await rowMenu("Structural Member1", "Unsuppress");
  S = await state(pg);
  const d2 = await doc();
  check("W22b", !d2.features.some(f => f.suppressed) && S.bodies === 5 && !S.bad.length, "Unsuppress brings the member and its trim back", { bodies: S.bodies, bad: S.bad }, await snap(pg, "unsuppress"));
}

// ---------- W23: save and reopen: members, cut list and its properties come back ----------
if (want("save")) {
  const before = { items: await cutItems(), d: await doc() };
  const file = await saveModel(pg, `${OUT}/weldments3-files`, "Frame");
  await newPart();
  await openFiles(pg, [file]);
  await pg.waitForFunction(() => window.__sv.model.last()?.cutList?.length, null, { timeout: 120000 }).catch(() => {});
  await idle(pg);
  S = await state(pg);
  const items = await cutItems();
  const d = await doc();
  check("W23", JSON.stringify(items) === JSON.stringify(before.items) && JSON.stringify(d.cutProps) === JSON.stringify(before.d.cutProps) && d.subWelds?.length === 1 && d.stock?.len === 6000 && !S.bad.length, "Save and reopen: the cut list, its typed properties, the sub-weldment and the stock bar come back", { file, items, props: d.cutProps, bad: S.bad }, await snap(pg, "reopened"));
}

await finish(browser, pg);
