// A shared vault worked on by two people at once (vault tests A2/C7, two-user list VS-*): two windows of one
// browser profile share the browser's own storage, which stands in for two computers on one vault folder.
// Each window has its own user name and computer name; everything else is clicks, keys and the file chooser.
// The two names are given per window by wrapping localStorage reads of mc:vaultUser / mc:computer (the only
// set-up not done through the interface, since one browser profile has one localStorage).
import { writeFileSync, mkdirSync } from "node:fs";
import { cloudRig, onCloud, signIn } from "./cloudrig.mjs";
import { WS, launch, BASE, OUT as BASE_OUT, results, check, idle, makeBlock } from "./lib.mjs";

const OUT = process.env.HT_OUT ? BASE_OUT : "/mnt/project-files/tests/vault-shared-run1";
mkdirSync(OUT, { recursive: true });
let shot = 0;
const snap = async (pg, label) => { const f = `${OUT}/${pg.name}-${String(++shot).padStart(2, "0")}-${label}.png`; await pg.screenshot({ path: f }); return f; };

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
// HT_CLOUD=1: two people on a cloud vault, each in a browser profile of their own, signed in with their own address.
const rig = process.env.HT_CLOUD ? await cloudRig() : null;
const page = async (name, user, computer) => {
  const pg = await (rig ? await browser.newContext({ viewport: { width: 1440, height: 900 } }) : ctx).newPage();
  pg.name = name;
  pg.errors = [];
  pg.on("pageerror", e => pg.errors.push(e.message));
  pg.on("console", m => { if (m.type() === "error") pg.errors.push(m.text()); });
  await pg.addInitScript(([u, c]) => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { return k === "mc:vaultUser" ? u : k === "mc:computer" ? c : get.call(this, k); };
    localStorage.setItem("sv:tips", "off");
  }, [user, computer]);
  await pg.goto(`${BASE}/index.html?debug`);
  await pg.waitForFunction(() => window.__sv);
  if (rig) { await signIn(pg, rig, `${user.toLowerCase()}@example.com`); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); onCloud(pg); }
  return pg;
};
const vmenu = async (pg, id) => {
  await pg.click("#vault-btn");
  await pg.waitForSelector(`#vault-menu [data-v="${id}"]`);
  await pg.click(`#vault-menu [data-v="${id}"]`);
};
const dlg = "#vault-dlg[open]";
const toasts = pg => pg.$$eval(".toast", els => els.map(e => e.textContent.trim()));
const lastToast = async (pg, re) => { try { await pg.waitForFunction(r => [...document.querySelectorAll(".toast")].some(e => new RegExp(r).test(e.textContent)), re.source, { timeout: 8000 }); } catch { /* reported below */ } return (await toasts(pg)).find(x => re.test(x)) ?? (await toasts(pg)).join(" | "); };
/** The window comes to the front, as when the person clicks it: the page gets its focus event. */
const front = async pg => { await pg.bringToFront(); await pg.evaluate(() => window.dispatchEvent(new Event("focus"))); await pg.waitForTimeout(900); };
const rowOf = (pg, path) => pg.evaluate(p => {
  const f = window.__sv.vault.vault?.cache?.files?.find?.(x => x.path === p);
  const b = [...document.querySelectorAll("#vault-panel .v-row")].find(r => r.querySelector(".v-name")?.textContent.includes(p.split("/").pop()));
  return { text: b?.textContent.trim() ?? null, id: b?.dataset.id ?? f?.id ?? null };
}, path);

const name = `Team${Date.now() % 100000}`;
const A = await page("andrey", "Andrey", "PC-Andrey");

// VS-1: Andrey makes a browser vault, marks it shared and gives both people roles.
await vmenu(A, "new-ws");
await A.waitForTimeout(500);
await A.keyboard.type(name);
await A.keyboard.press("Enter");
await A.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
await vmenu(A, "settings");
await A.waitForSelector(`${dlg} [name="shared"]`);
await A.check(`${dlg} [name="shared"]`);
await A.fill(`${dlg} [name="roles"]`, "Andrey: Designer, Checker, Approver, Admin\nOlga: Designer, Checker, Approver");
const img1 = await snap(A, "settings");
await A.click(`${dlg} button[value="ok"]`);
await A.waitForTimeout(600);
const shared = await A.evaluate(() => window.__sv.vault.vault.info.shared);
check("VS-1", shared, "Vault settings ▸ Shared vault turns on shared records and roles", { shared }, img1);

// VS-2: Andrey models a block and saves it to the vault, then checks it in as version 1.
await makeBlock(A, 80, 50, 15);
await vmenu(A, "save");
await A.waitForTimeout(400);
if (await A.isVisible(`${dlg} button[value="ok"]`)) await A.click(`${dlg} button[value="ok"]`);
await A.waitForFunction(() => window.__sv.vault.openFileState?.mine, null, { timeout: 15000 }).catch(() => {});
await vmenu(A, "ci");
await A.waitForSelector(`${dlg} [name="comment"]`);
await A.fill(`${dlg} [name="comment"]`, "First block");
await A.click(`${dlg} button[value="ok"]`);
const t2 = await lastToast(A, /No changes|version/);
const files = await A.evaluate(async () => (await window.__sv.vault.vault.files()).map(f => ({ path: f.path, n: f.versions.length, co: !!f.checkout })));
const part = files[0]?.path;
const img2 = await snap(A, "checked-in");
check("VS-2", files.length === 1 && files[0].n === 1 && !files[0].co, "Save to vault, then Check in: one file, version 1, not checked out", { files, t2 }, img2);

// VS-3 (A2 in a shared store): Olga opens the same vault in her window and sees Andrey's file.
const B = await page("olga", "Olga", "PC-Olga");
// (a cloud with one vault opens it right after signing in)
if (!await B.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"), null, { timeout: rig ? 5000 : 1 }).catch(() => null)) await vmenu(B, `${WS}${name}`);
await B.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
await B.waitForTimeout(600);
const rowB = await rowOf(B, part);
const img3 = await snap(B, "olga-opens");
check("VS-3", !!rowB.text, "The second user opens the same vault and lists the first user's file", rowB, img3);

// VS-4: Olga opens the file (read-only until checked out) and checks it out.
await B.dblclick(`#vault-panel .v-row[data-id="${rowB.id}"]`);
await idle(B);
await B.waitForTimeout(800);
const roB = await B.evaluate(() => { const r = document.querySelector("#mc-ro"); return r && !r.hidden ? r.textContent.trim() : null; });
await vmenu(B, "co");
await B.waitForFunction(() => window.__sv.vault.openFileState?.mine, null, { timeout: 10000 }).catch(() => {});
const mineB = await B.evaluate(() => !!window.__sv.vault.openFileState?.mine);
const img4 = await snap(B, "olga-checked-out");
check("VS-4", !!roB && mineB, "A vault file opens read-only; Check out makes it the user's", { roB, mineB }, img4);

// VS-5: Andrey's window comes to the front: his list shows the file locked by Olga without a refresh click,
// and his menu no longer offers Check out.
await front(A);
const rowA = await rowOf(A, part);
const coA = await A.evaluate(() => { const s = window.__sv.vault.openFileState; return { can: !!s?.canCheckOut, mine: !!s?.mine }; });
const roA = await A.evaluate(() => { const r = document.querySelector("#mc-ro"); return r && !r.hidden ? r.textContent.trim() : null; });
const img5 = await snap(A, "andrey-sees-lock");
check("VS-5", /Olga/.test(rowA.text ?? "") && !coA.can && !coA.mine, "Coming back to the window shows the other user's check-out at once", { rowA: rowA.text, coA, roA }, img5);

// VS-6: Andrey's Check out is refused with the holder's name.
await A.click("#vault-btn");
await A.waitForSelector('#vault-menu [data-v="co"]');
const coItem = await A.$eval('#vault-menu [data-v="co"]', e => ({ off: e.disabled || e.getAttribute("aria-disabled") === "true", title: e.title || e.getAttribute("aria-description") || "" }));
await A.keyboard.press("Escape");
check("VS-6", coItem.off && /Olga/.test(coItem.title), "Check out is off for a file someone else holds, with the reason", coItem);

// VS-7: Andrey's Get latest leaves Olga's working copy alone and says why.
const before = await B.evaluate(async id => { const v = window.__sv.vault.vault; const f = (await v.files()).find(x => x.id === id); return f.checkout?.user; }, rowB.id);
await vmenu(A, "latest");
const t7 = await lastToast(A, /not updated.*Olga/);
const img7 = await snap(A, "andrey-latest-refused");
const after = await B.evaluate(async id => { const v = window.__sv.vault.vault; const f = (await v.files()).find(x => x.id === id); return f.checkout?.user; }, rowB.id);
check("VS-7", /Olga/.test(t7) && before === "Olga" && after === "Olga", "Get latest on a file someone else holds is refused and keeps their copy", { t7, before, after }, img7);

// VS-8: Olga changes the part (units to inches), saves and checks in version 2.
await front(B);
await B.click("#st-units");
await B.click('#st-units-menu [data-u="in"]');
await B.waitForTimeout(500);
await B.keyboard.press("Control+s");
await B.waitForTimeout(1200);
await vmenu(B, "ci");
await B.waitForSelector(`${dlg} [name="comment"]`);
await B.fill(`${dlg} [name="comment"]`, "Inches for the US shop");
await B.click(`${dlg} button[value="ok"]`);
const t8 = await lastToast(B, /version 2/);
const n8 = await B.evaluate(async id => (await window.__sv.vault.vault.files()).find(x => x.id === id).versions.length, rowB.id);
const img8 = await snap(B, "olga-v2");
check("VS-8", /version 2/.test(t8) && n8 === 2, "The second user's change goes in as version 2", { t8, n8 }, img8);

// VS-9 (C7): Andrey's window shows the newer version and Get latest brings Olga's change into his open part.
await front(A);
const rowA2 = await rowOf(A, part);
await vmenu(A, "latest");
await A.waitForTimeout(1500);
await idle(A);
const unitsA = await A.evaluate(() => window.__sv.modeller.store?.doc?.units?.length ?? window.__sv.model?.doc?.()?.units?.length ?? null);
const unitsBtn = await A.$eval("#st-units", e => e.textContent.trim());
const t9 = (await toasts(A)).join(" | ");
const img9 = await snap(A, "andrey-got-v2");
check("VS-9", /in/.test(unitsBtn) || unitsA === "in", "Get latest brings the other user's version 2 into the open part", { rowA2: rowA2.text, unitsA, unitsBtn, t9 }, img9);

// VS-10: Andrey checks out now that Olga checked in, and Olga's window shows his lock when she comes back.
await vmenu(A, "co");
await A.waitForFunction(() => window.__sv.vault.openFileState?.mine, null, { timeout: 10000 }).catch(() => {});
await front(B);
const rowB2 = await rowOf(B, part);
const img10 = await snap(B, "olga-sees-andrey");
check("VS-10", /Andrey/.test(rowB2.text ?? ""), "The lock passes back: the first user checks out, the second sees it", { rowB2: rowB2.text }, img10);

// VS-11: Olga's notifications name Andrey's work, not her own.
const notes = await B.evaluate(async () => (await window.__sv.vault.vault.notifications("")).map(n => `${n.user} ${n.action}`));
check("VS-11", notes.length > 0 && notes.every(n => !n.startsWith("Olga ")), "Notifications list only the other user's actions", { notes: notes.slice(0, 6) });

// VS-12: Andrey undoes his check-out; both windows agree the file is free.
await vmenu(A, "undo");
await A.waitForSelector("#confirm[open]");
await A.click('#confirm [data-a="ok"]');
await A.waitForTimeout(900);
await front(B);
const free = await B.evaluate(async id => !(await window.__sv.vault.vault.files()).find(x => x.id === id).checkout, rowB.id);
const coB = await B.evaluate(() => !!window.__sv.vault.openFileState?.canCheckOut);
const img12 = await snap(B, "free-again");
check("VS-12", free && coB, "Undo check-out frees the file for the other user", { free, coB }, img12);

for (const pg of [A, B]) if (pg.errors.length) check(`${pg.name}-errors`, false, "no errors in the page", pg.errors.slice(0, 5));
await browser.close();
const fails = results.filter(r => !r.ok);
writeFileSync(`${OUT}/report.md`, `# Shared vault, two users\n\n${results.map(r => `- ${r.ok ? "PASS" : "FAIL"} ${r.id}: ${r.what}${r.detail ? ` \`${JSON.stringify(r.detail).slice(0, 400)}\`` : ""}`).join("\n")}\n`);
console.log(`${results.length - fails.length}/${results.length} passed`);
process.exit(fails.length ? 1 : 0);
