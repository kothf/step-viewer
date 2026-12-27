// The cloud vault by hand (src/pdm/cloud.ts, server/vault): connecting with the Cloudflare sign-in, the 5 GB room, two
// devices of one person, no connection, a full cloud, copying a vault up, deleting and putting back, signing out.
// Every step is a click or key on the packaged app; the server runs in this process (cloudrig.mjs) with a stand-in for
// Cloudflare Access. The older vault lists run on a cloud vault with HT_CLOUD=1 (vault, vault2, vault4, vaultux,
// vaultshared, vaultdrw, aivault, thermalvault, sweep-vault, vaulttour).
//   CV-1 connect: an address that is none, a server that is not there, then the right one; cancel on the sign-in page; allow
//   CV-2 the first cloud vault: an empty and a taken name are refused at the field; the line shows the room used
//   CV-3 save a part, check it in: version 1 in the cloud; the line counts it; no axe finding in panel and dialogs
//   CV-4 a second device of the same person: the check-out made on the first one goes on there
//   CV-5 no connection: the line says so, Ctrl+S refuses and keeps the change, and it comes back by itself
//   CV-6 a full cloud: Ctrl+S says how full it is and the change stays; Make room… opens Storage
//   CV-7 a vault in the browser copied to the cloud opens there with its versions; Stop copying leaves nothing
//   CV-8 Cloud vaults: delete, put back, delete for good asks; the open vault is marked
//   CV-9 signed out from another device: the line offers Sign in, which goes on where it was
//   CV-10 after a reload the start card reopens the cloud vault; sign out takes its rows away
//   CV-11 Russian: no English left in the menu, the dialogs and the line; 375 px: the dialogs fit
import { check, changePart, finish, idle, launch, makeBlock, snap, BASE } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
import { cloudRig, signIn } from "./cloudrig.mjs";

const rig = await cloudRig(), browser = await launch();
const device = async name => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage();
  pg.name = name; pg.errors = [];
  pg.on("pageerror", e => pg.errors.push(e.message));
  await pg.goto(`${BASE}/index.html?debug`);
  await pg.evaluate(() => localStorage.setItem("sv:tips", "off"));
  await pg.goto(`${BASE}/index.html?debug`);
  await pg.waitForFunction(() => window.__sv);
  return pg;
};
const pg = await device("cloud");
const dlg = "#vault-dlg[open]";
const menu = async (p, id) => { await p.click("#vault-btn"); await p.click(`#vault-menu [data-v="${id}"]`); };
const line = p => p.$eval("#vault-panel .v-cloud", e => e.textContent.replace(/\s+/g, " ").trim()).catch(() => "");
const lineIs = (p, re, ms = 15000) => p.waitForFunction(s => new RegExp(s).test(document.querySelector("#vault-panel .v-cloud")?.textContent ?? ""), re.source, { timeout: ms }).then(() => true, () => false);
const toastIs = (p, re) => p.waitForFunction(s => [...document.querySelectorAll("#toasts .toast .msg")].map(e => e.textContent).find(x => new RegExp(s).test(x)), re.source, { timeout: 15000 }).then(h => h.jsonValue(), () => "");
const chip = p => p.$eval("#doc-vault", e => e.textContent).catch(() => "");
const text = (p, sel) => p.$eval(sel, e => e.textContent.replace(/\s+/g, " ").trim()).catch(() => "");
const file = () => pg.evaluate(async () => { const f = window.__sv.vault.files[0]; return f && { n: f.versions.length, co: f.checkout?.user ?? "" }; });
pg.setDefaultTimeout(12000);
const step = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, "step threw", { e: e.message.slice(0, 300) }, await snap(pg, `${id}-err`)); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); } };

await step("CV-1", async () => {
  await menu(pg, "connect-cloud");
  const f0 = await pg.evaluate(() => document.activeElement?.id);
  await pg.keyboard.type("my server"); await pg.keyboard.press("Enter");
  const e1 = await text(pg, "#cl-url-err"), ax1 = await axeOf(pg, dlg);
  await pg.fill("#cl-url", "http://127.0.0.1:9"); await pg.keyboard.press("Enter");
  await pg.waitForFunction(() => /No cloud vault/.test(document.querySelector("#cl-url-err")?.textContent ?? ""));
  const e2 = await text(pg, "#cl-url-err"), img = await snap(pg, "CV-1-address");
  await pg.fill("#cl-url", rig.address); await pg.keyboard.press("Enter");
  await pg.waitForSelector(".cl-open");
  const code = await text(pg, ".cl-code"), ax2 = await axeOf(pg, dlg);
  await snap(pg, "CV-1-code");
  let [page] = await Promise.all([pg.context().waitForEvent("page"), pg.click(".cl-open")]);
  await page.waitForSelector(".code");
  const there = await text(page, ".code"), axp = await axeOf(page, "main").catch(() => []);
  await page.screenshot({ path: (await snap(pg, "CV-1-wait")).replace("wait", "signin-page") });
  await page.click('button[value="cancel"]'); await page.waitForSelector("h1"); await page.close();
  await pg.waitForSelector('[data-cl="again"]', { timeout: 10000 });
  const denied = await text(pg, `${dlg} .v-err`);
  await pg.click('[data-cl="again"]'); await pg.waitForSelector(".cl-open");
  [page] = await Promise.all([pg.context().waitForEvent("page"), pg.click(".cl-open")]);
  await Promise.all([page.waitForResponse(r => r.request().method() === "POST"), page.click('button[value="allow"]')]);
  const done = await text(page, "h1"); await page.close();
  const said = await toastIs(pg, /Signed in as Andrey/);
  check("CV-1", f0 === "cl-url" && /not a web address/.test(e1) && /No cloud vault answers/.test(e2) && code === there && /cancelled/.test(denied) && /signed in/.test(done) && said && !ax1.length && !ax2.length && !axp.length, "connect: wrong addresses refused at the field, same code on both sides, cancel, then allow", { f0, e1, e2, code, there, denied, done, said, ax1, ax2, axp }, img);
});

await step("CV-2", async () => {
  await pg.waitForSelector("#cl-name");
  await pg.keyboard.press("Enter");
  const e1 = await text(pg, "#cl-name-err");
  await rig.store.create("Taken");
  await pg.fill("#cl-name", "taken"); await pg.keyboard.press("Enter");
  await pg.waitForFunction(() => /exists/.test(document.querySelector("#cl-name-err").textContent));
  const e2 = await text(pg, "#cl-name-err"), focus = await pg.evaluate(() => document.activeElement.id);
  await pg.fill("#cl-name", "Gearbox"); await pg.keyboard.press("Enter");
  await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
  const l = await lineIs(pg, /KB of 5 GB used/);
  check("CV-2", /Type a name/.test(e1) && /exists already/.test(e2) && focus === "cl-name" && l, "the first cloud vault: names refused at the field, the line shows the room", { e1, e2, focus, line: await line(pg) }, await snap(pg, "CV-2-open"));
});

await step("CV-3", async () => {
  await makeBlock(pg, 80, 50, 15);
  await menu(pg, "save"); await pg.waitForFunction(() => window.__sv.vault.openFileState?.mine, null, { timeout: 15000 });
  const c1 = await chip(pg);
  await changePart(pg); await pg.keyboard.press("Control+s"); await pg.waitForFunction(() => /modified/.test(document.querySelector("#doc-vault").textContent), null, { timeout: 10000 });
  await menu(pg, "ci"); await pg.waitForSelector(`${dlg} [name=comment]`); await pg.keyboard.type("Inches"); await pg.click(`${dlg} button[value=ok]`);
  await pg.waitForFunction(() => /v2/.test(document.querySelector("#doc-vault").textContent), null, { timeout: 10000 });
  const f = await file(), ax = await axeOf(pg, "#vault-panel");
  await menu(pg, "explorer"); await pg.waitForSelector("#vault-ex .vx-row"); const ex = await text(pg, "#vault-ex .vx-cloud"), ax2 = await axeOf(pg, "#vault-ex"), img = await snap(pg, "CV-3-explorer");
  await pg.click('[data-dtx="@extra"]');
  check("CV-3", /checked out to you/.test(c1) && f.n === 2 && !f.co && /of 5 GB used/.test(ex) && !ax.length && !ax2.length, "save, change, check in: two versions in the cloud; the explorer has the line too", { c1, f, ex, ax, ax2 }, img);
});

let two;
await step("CV-4", async () => {
  await menu(pg, "co"); await pg.waitForFunction(() => window.__sv.vault.openFileState?.mine);
  await changePart(pg); await pg.keyboard.press("Control+s"); await pg.waitForFunction(() => /modified/.test(document.querySelector("#doc-vault").textContent), null, { timeout: 10000 });
  two = await device("laptop");
  await signIn(two, rig);
  const list = await text(two, dlg), img0 = await snap(two, "CV-4-list");
  await two.click('[data-cl="open:Gearbox"]');
  await two.waitForSelector("#vault-panel .v-row");
  const row = await text(two, "#vault-panel .v-row");
  await two.dblclick("#vault-panel .v-row"); await idle(two); await two.waitForTimeout(800);
  const c = await chip(two), unit = await text(two, "#st-units");
  await menu(two, "ci"); await two.waitForSelector(`${dlg} [name=comment]`); await two.keyboard.type("From the laptop"); await two.click(`${dlg} button[value=ok]`);
  await two.waitForFunction(() => /v3/.test(document.querySelector("#doc-vault").textContent), null, { timeout: 10000 });
  await pg.waitForTimeout(2100); await pg.evaluate(() => window.dispatchEvent(new Event("focus")));
  await pg.waitForFunction(() => window.__sv.vault.files[0].versions.length === 3, null, { timeout: 10000 });
  check("CV-4", /Gearbox/.test(list) && /Taken/.test(list) && /modified/.test(row) && /checked out to you/.test(c) && /mm/.test(unit) && !(await file()).co, "another device: the same check-out and the unsaved version go on there; its check-in shows on the first", { list: list.slice(0, 200), row, c, unit, first: await file() }, img0);
});

await step("CV-5", async () => {
  if (!await pg.evaluate(() => window.__sv.vault.openFileState?.mine)) { await menu(pg, "latest"); await pg.waitForTimeout(1500); await menu(pg, "co"); await pg.waitForFunction(() => window.__sv.vault.openFileState?.mine); await pg.waitForTimeout(800); }
  rig.down = true;
  await changePart(pg); await pg.keyboard.press("Control+s");
  const said = await toastIs(pg, /cannot be reached/), off = await lineIs(pg, /No connection to the cloud/), dirty = await pg.evaluate(() => window.__sv.modeller.store.dirty), rows = await pg.$$eval("#vault-panel .v-row", r => r.length), img = await snap(pg, "CV-5-offline"), ax = await axeOf(pg, "#vault-panel");
  rig.down = false;
  const back = await lineIs(pg, /of 5 GB used/, 20000);
  await pg.keyboard.press("Control+s"); await pg.waitForFunction(() => !window.__sv.modeller.store.dirty, null, { timeout: 10000 });
  check("CV-5", said && off && dirty && rows === 1 && back && !ax.length, "no connection: said in the line, the save is refused and the change kept; the connection comes back by itself and Ctrl+S works", { said, off, dirty, rows, back, ax }, img);
});

await step("CV-6", async () => {
  const was = rig.store.limit; rig.store.limit = rig.store.used + 100;
  await changePart(pg); await pg.keyboard.press("Control+s");
  // the part is under 1 KB over the working copy already stored, so it does not fit
  const said = await toastIs(pg, /cloud vault is full/), dirty = await pg.evaluate(() => window.__sv.modeller.store.dirty), low = await lineIs(pg, /Make room/), img = await snap(pg, "CV-6-full");
  await pg.click("#t-vault"); await snap(pg, "CV-6-line"); await pg.click('#vault-panel [data-cl="room"]'); await pg.waitForSelector(`${dlg} [name=keep]`);
  const st = await text(pg, dlg); await pg.keyboard.press("Escape");
  rig.store.limit = was;
  await pg.keyboard.press("Control+s"); await pg.waitForFunction(() => !window.__sv.modeller.store.dirty, null, { timeout: 10000 });
  check("CV-6", said && dirty && low && /Purge old versions/.test(st), "a full cloud: the save says how full it is, the change stays; Make room… opens Storage", { said, dirty, low, st: st.slice(0, 120) }, img);
});

await step("CV-7", async () => {
  await menu(pg, "close"); await pg.waitForTimeout(500); if (await pg.isVisible(`${dlg} button[value=close]`)) await pg.click(`${dlg} button[value=close]`);
  await menu(pg, "new-ws"); await pg.waitForTimeout(400); await pg.fill("#v-name", "Old"); await pg.keyboard.press("Enter");
  await pg.waitForFunction(() => window.__sv.vault.vault?.info.name === "Old");
  await pg.setInputFiles("#v-files", Array.from({ length: 12 }, (_x, i) => ({ name: `note${i}.txt`, mimeType: "text/plain", buffer: Buffer.alloc(300_000, i + 1) })));
  await pg.waitForFunction(() => window.__sv.vault.files.length === 12, null, { timeout: 20000 });
  await menu(pg, "tocloud"); await pg.waitForSelector("#cl-name");
  const ask = await text(pg, dlg), img = await snap(pg, "CV-7-copy"), val = await pg.inputValue("#cl-name");
  await pg.route("**/api/file/**", async r => { await new Promise(x => setTimeout(x, 250)); await r.continue(); });
  await pg.keyboard.press("Enter"); await pg.waitForSelector(".cl-prog"); await pg.waitForTimeout(900);
  const prog = await text(pg, "#cl-prog"); await snap(pg, "CV-7-progress");
  await pg.click(`${dlg} button[value=cancel]`);
  const stopped = await toastIs(pg, /Copying was stopped/); await pg.waitForTimeout(1500);
  const left = [...rig.store.vaults.keys()].join(), gone = rig.store.trash.size;
  await pg.unroute("**/api/file/**");
  await menu(pg, "tocloud"); await pg.waitForSelector("#cl-name"); await pg.keyboard.press("Enter");
  await pg.waitForFunction(() => window.__sv.vault.where === "cloud" && window.__sv.vault.files.length === 12, null, { timeout: 30000 });
  check("CV-7", val === "Old" && /stays where it is/.test(ask) && /of \d+ files/.test(prog) && stopped && !/Old/.test(left) && !gone, "a browser vault copied to the cloud: stopping leaves nothing, then all 12 files are there", { val, ask: ask.slice(0, 200), prog, stopped, left, gone, now: [...rig.store.vaults.keys()] }, img);
});

await step("CV-8", async () => {
  await menu(pg, "cloud"); await pg.waitForSelector('[data-cl="open:Old"]'); await pg.waitForFunction(() => document.querySelector("#vault-dlg .v-body").getAttribute("aria-busy") === "false");
  const now = await text(pg, '[data-cl="open:Old"]'), ax = await axeOf(pg, dlg), img = await snap(pg, "CV-8-list");
  await pg.click('[data-cl="del:Taken"]'); await pg.waitForSelector('[data-cl^="back:"]');
  const f1 = await pg.evaluate(() => document.activeElement?.dataset.cl ?? ""), t1 = await text(pg, ".cl-gone");
  await snap(pg, "CV-8-deleted");
  await pg.keyboard.press("Enter"); await pg.waitForSelector('[data-cl="open:Taken"]');
  await pg.waitForFunction(() => document.querySelector("#vault-dlg .v-body").getAttribute("aria-busy") === "false");
  await pg.click('[data-cl="del:Taken"]'); await pg.waitForSelector('[data-cl^="kill:"]'); await pg.waitForFunction(() => document.querySelector("#vault-dlg .v-body").getAttribute("aria-busy") === "false");
  await pg.click('[data-cl^="kill:"]'); await pg.waitForSelector("#confirm[open]");
  const q = await text(pg, "#confirm"), focus = await pg.evaluate(() => document.activeElement.textContent); await snap(pg, "CV-8-confirm");
  await pg.click("#confirm [data-a=ok]"); await pg.waitForFunction(() => !document.querySelector('[data-cl^="kill:"]'));
  await pg.click(".cl-dev summary"); await pg.waitForSelector('.cl-dev [data-cl="out"]'); const dev = await text(pg, ".cl-dev"); await snap(pg, "CV-8-devices");
  await pg.keyboard.press("Escape");
  check("CV-8", /Open now/.test(now) && /^back:/.test(f1) && /kept until/.test(t1) && /Taken/.test(q) && /cannot be undone/.test(q) && /this one/.test(dev) && !rig.store.trash.size && !ax.length, "Cloud vaults: delete, put back with the focus there, delete for good asks by name; devices listed", { now, f1, t1, q, focus, dev, ax }, img);
});

await step("CV-9", async () => {
  await menu(two, "cloud"); await two.click(".cl-dev summary"); await two.waitForSelector('.cl-dev [data-cl^="dev:"]');
  await two.click('.cl-dev [data-cl^="dev:"]'); await two.waitForFunction(() => !document.querySelector('.cl-dev [data-cl^="dev:"]')); await two.keyboard.press("Escape");
  await pg.waitForTimeout(2100); await pg.evaluate(() => window.dispatchEvent(new Event("focus")));
  const out = await lineIs(pg, /You are signed out/), img = await snap(pg, "CV-9-signedout");
  await pg.click('#vault-panel [data-cl="signin"]'); await pg.waitForSelector(".cl-open");
  const [page] = await Promise.all([pg.context().waitForEvent("page"), pg.click(".cl-open")]);
  await Promise.all([page.waitForResponse(r => r.request().method() === "POST"), page.click('button[value="allow"]')]); await page.close();
  const back = await lineIs(pg, /of 5 GB used/), rows = await pg.$$eval("#vault-panel .v-row", r => r.length);
  check("CV-9", out && back && rows === 12, "signed out from another device: the line offers Sign in, and the vault is still there after", { out, back, rows }, img);
});

await step("CV-10", async () => {
  await pg.reload(); await pg.waitForFunction(() => window.__sv); await pg.waitForSelector("#empty-vault", { timeout: 8000 });
  const card = await text(pg, "#empty-vault"); await pg.click("#empty-vault");
  await pg.waitForFunction(() => window.__sv.vault.files.length === 12, null, { timeout: 15000 });
  await menu(pg, "cloud"); await pg.waitForSelector('.cl-foot [data-cl="out"]'); await pg.waitForFunction(() => document.querySelector("#vault-dlg .v-body").getAttribute("aria-busy") === "false"); await pg.click('.cl-foot [data-cl="out"]');
  const said = await toastIs(pg, /Signed out of the cloud/);
  await pg.click("#vault-btn"); await pg.waitForSelector("#vault-menu button"); const items = await pg.$$eval("#vault-menu [data-v]", b => b.map(x => x.dataset.v)), img = await snap(pg, "CV-10-menu"); await pg.keyboard.press("Escape");
  const key = await pg.evaluate(() => [localStorage.getItem("mc:cloud"), (localStorage.getItem("mc:aiKeys") ?? "").includes("cloud")]);
  check("CV-10", /Old/.test(card) && said && items.includes("connect-cloud") && !items.some(x => x.startsWith("cloud")) && !key[0] && !key[1] && rig.devices.byHash.size === 1, "after a reload the start card reopens it; signing out takes the rows and the key away, here and on the server", { card, said, items, key, devices: rig.devices.byHash.size }, img);
});

await step("CV-11", async () => {
  await pg.click("#lang-btn"); await pg.waitForTimeout(500);
  const left = sel => pg.evaluate(s => { const out = new Set(); const walk = n => { if (n.nodeType === 3) { const x = n.textContent.trim(); if (/[A-Za-z]{3,}/.test(x) && !/[А-Яа-яЁё]/.test(x) && !/MöbiusCAD|ZIP|example\.com|^\d/.test(x) && !n.parentElement.closest("[translate=no], .sr-only")) out.add(x.slice(0, 60)); } else n.childNodes.forEach(walk); }; document.querySelectorAll(s).forEach(walk); return [...out]; }, sel);
  await pg.click("#vault-btn"); await pg.waitForSelector("#vault-menu button"); const m = await left("#vault-menu"); await pg.click('#vault-menu [data-v="connect-cloud"]');
  const a = await left(dlg); await pg.fill("#cl-url", rig.address); await pg.keyboard.press("Enter"); await pg.waitForSelector(".cl-open"); const b = await left(dlg), img = await snap(pg, "CV-11-ru");
  await pg.setViewportSize({ width: 375, height: 760 }); await pg.waitForTimeout(400);
  const box = await pg.$eval(dlg, d => { const r = d.getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, sw: d.scrollWidth - d.clientWidth }; }); await snap(pg, "CV-11-375");
  const [page] = await Promise.all([pg.context().waitForEvent("page"), pg.click(".cl-open")]);
  await Promise.all([page.waitForResponse(r => r.request().method() === "POST"), page.click('button[value="allow"]')]); await page.close();
  await pg.waitForFunction(() => /Gearbox/.test(document.querySelector("#vault-dlg[open]")?.textContent ?? "") && document.querySelector("#vault-dlg .v-body").getAttribute("aria-busy") === "false");
  const c = await left(dlg), box2 = await pg.$eval(dlg, d => { const r = d.getBoundingClientRect(); return { l: r.left, r: r.right, sw: d.scrollWidth - d.clientWidth }; }); await snap(pg, "CV-11-list-375");
  check("CV-11", !m.length && !a.length && !b.length && !c.length && box.l >= 0 && box.r <= 375 && box.sw <= 0 && box2.r <= 375 && box2.sw <= 0, "Russian: no English left; at 375 px the dialogs fit", { m, a, b, c, box, box2 }, img);
});
pg.errors.push(...(two?.errors ?? []));
await finish(browser, pg);
